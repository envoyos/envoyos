/**
 * Job submissions, scoped reads and operator commands.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { SessionActor } from "@envoyos/api/Security"
import { applicationRuns, execution, submissions } from "@envoyos/api/Workflows"
import { installations } from "@envoyos/applications/Schema"
import { displayName } from "@envoyos/applications/Uses"
import { Database } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import * as Approvals from "@envoyos/workflows/Approvals"
import { AppCallProof } from "@envoyos/workflows/Installed"
import * as Jobs from "@envoyos/workflows/Jobs"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import * as Runs from "@envoyos/workflows/Runs"
import * as Policies from "@envoyos/workflows/WorkerPolicies"
import { eq } from "drizzle-orm"
import { Array, Effect, Option, Schema } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import * as WorkflowsFailure from "./Failure.ts"

const typed = Failure.declare(WorkflowsFailure.job)

const json = Schema.decodeUnknownEffect(Schema.NullOr(Schema.Json))

// The output column holds what the job wrote. Decoding it here keeps the wire type without a cast, and a value that
// is not JSON dies as a defect.
const run = <Row extends { readonly output: unknown }>(row: Row) =>
  Effect.map(json(row.output), (output) => ({ ...row, output }))

// The owner's run detail names the app that called a provided operation, even after that app is removed.
const called = Effect.fnUntraced(
  function*<Row extends { readonly output: unknown; readonly checkpoint: unknown }>(row: Row) {
    const view = yield* run(row)
    if (!Schema.is(AppCallProof)(row.checkpoint)) return view

    const installation = row.checkpoint.caller
    const [caller] = yield* (yield* Database).select().from(installations).where(eq(installations.id, installation))

    return {
      ...view,
      caller: { installation, app: caller?.slug ?? null, name: caller ? displayName(caller) : null }
    }
  }
)

const runs = <Row extends { readonly output: unknown }>(rows: ReadonlyArray<Row>) => Effect.forEach(rows, run)

const found = <A>(item: Option.Option<A>) =>
  Option.isNone(item) ? Effect.fail(new Missing()) : Effect.succeed(item.value)

/**
 * Mounts submission under the registered application prefix.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submissionRoutes = (app: string) => {
  const group = submissions(app).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), group.identifier, (h) =>
    h.handleAll({
      submit: ({ params, payload }) =>
        Effect.flatMap(
          SessionActor,
          (actor) => Runs.submit({ ...payload, app, owner: actor.id, job: params.name, guest: actor.kind === "guest" })
        ).pipe(
          Effect.flatMap(run),
          typed
        )
    }))

  return { group, layer }
}

/**
 * Restricts run inspection to the submitting principal and application.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const runRoutes = (app: string) => {
  const group = applicationRuns(app).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), group.identifier, (h) =>
    h.handleAll({
      list: () => Effect.flatMap(SessionActor, (actor) => Runs.list(app, actor.id)).pipe(Effect.flatMap(runs), typed),
      inspect: ({ params }) =>
        Effect.flatMap(SessionActor, (actor) => Runs.get(params.id, app, actor.id)).pipe(Effect.flatMap(run), typed)
    }))

  return { group, layer }
}

/**
 * Builds owner controls for approvals, cancellation and reconciliation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const management = () => {
  const owner = <A, E, R>(work: (id: string) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(SessionActor, (actor) => work(actor.id)).pipe(typed)

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(execution), "execution", (h) =>
    h.handleAll({
      policies: () => owner(() => Policies.inspect()),
      policy: ({ params, payload }) => owner((id) => Policies.change(id, params.id, payload)),
      jobs: () => owner(() => Jobs.catalogue()),
      job: ({ params }) =>
        owner(() =>
          Effect.flatMap(
            Jobs.catalogue(),
            (jobs) => found(Array.findFirst(jobs, (job) => job.app === params.app && job.name === params.name))
          )
        ),
      runs: ({ query }) =>
        owner(() =>
          Effect.flatMap(Runs.page(query), (page) => Effect.map(runs(page.items), (items) => ({ ...page, items })))
        ),
      inspect: ({ params }) => owner(() => Effect.flatMap(Runs.get(params.id), called)),
      journal: ({ params }) => owner((id) => inspectJournal(id, params.id)),
      resolveJournal: ({ params, payload }) =>
        owner((id) => resolveJournal(id, params.id, payload.generation, payload.decision)),
      attempts: ({ params }) => owner(() => Runs.attempts(params.id)),
      progress: ({ params }) => owner(() => Runs.progress(params.id)),
      cancel: ({ params }) => owner((id) => Effect.flatMap(Runs.cancel(params.id, id), run)),
      retry: ({ params, payload }) => owner(() => Effect.flatMap(Runs.retry(params.id, payload.key), run)),
      signal: ({ params, payload }) =>
        owner((id) => Effect.flatMap(Approvals.signal(params.id, id, payload.generation, payload.kind), run)),
      approvals: () => owner((id) => Approvals.list(id)),
      approval: ({ params }) =>
        owner((id) => Approvals.list(id, params.id).pipe(Effect.flatMap((rows) => found(Array.head(rows))))),
      approve: ({ params, payload }) =>
        owner((id) => Effect.flatMap(Approvals.decide(params.id, id, payload.digest, "approve"), run)),
      reject: ({ params, payload }) =>
        owner((id) => Effect.flatMap(Approvals.decide(params.id, id, payload.digest, "reject"), run))
    }))

  return { group: execution, layer }
}
