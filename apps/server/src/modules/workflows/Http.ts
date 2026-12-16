/**
 * Job submissions, scoped reads and operator commands.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { applicationRuns, operations, submissions } from "@envoyos/api/Workflows"
import * as Approvals from "@envoyos/workflows/Approvals"
import { JobError, jobs } from "@envoyos/workflows/Jobs"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import * as Runs from "@envoyos/workflows/Runs"
import * as Policies from "@envoyos/workflows/WorkerPolicies"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { access, owner } from "../system/Access.ts"

const found = <A>(item: A | undefined) =>
  item === undefined ? Effect.fail(new JobError({ reason: "Missing" })) : Effect.succeed(item)

/**
 * Mounts submission under the registered application prefix.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const submissionRoutes = (apps: ReadonlyArray<string>, app: string) => {
  const id = "submission:" + app
  const group = submissions(id).prefix(`/${app}`)
  const authorized = access(apps, app)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (h) => h.handleAll({
    submit: ({ params, payload }) =>
      authorized((actor) =>
        Runs.submit({ ...payload, app, owner: actor.id, job: params.name, guest: actor.kind === "guest" })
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
export const runRoutes = (apps: ReadonlyArray<string>, app: string) => {
  const id = "runs:" + app
  const group = applicationRuns(id).prefix(`/${app}`)
  const authorized = access(apps, app)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (h) => h.handleAll({
    list: () => authorized((actor) => Runs.list(app, actor.id)),
    inspect: ({ params }) => authorized((actor) => Runs.get(params.id, app, actor.id))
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
export const management = (apps: ReadonlyArray<string>) => {
  const authorized = owner(apps)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(operations), "execution", (h) => h.handleAll({
    policies: () => authorized(() => Policies.inspect()),
    policy: ({ params, payload }) => authorized((id) => Policies.change(id, params.id, payload)),
    jobs: () => authorized(() => Effect.succeed(jobs)),
    job: ({ params }) => authorized(() => found(jobs.find((job) => job.name === params.name))),
    runs: () => authorized(() => Runs.list()),
    inspect: ({ params }) => authorized(() => Runs.get(params.id)),
    journal: ({ params }) => authorized((id) => inspectJournal(id, params.id)),
    resolveJournal: ({ params, payload }) =>
      access(apps, "system")((actor) =>
        actor.fresh
          ? resolveJournal(actor.id, params.id, payload.generation, payload.decision)
          : Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag: "FreshSignInRequired" }, { status: 403 }))
      ),
    attempts: ({ params }) => authorized(() => Runs.attempts(params.id)),
    progress: ({ params }) => authorized(() => Runs.progress(params.id)),
    cancel: ({ params }) => authorized((id) => Runs.cancel(params.id, id)),
    retry: ({ params, payload }) => authorized(() => Runs.retry(params.id, payload.key)),
    signal: ({ params, payload }) =>
      authorized((id) => Approvals.signal(params.id, id, payload.generation, payload.kind)),
    approvals: () => authorized((id) => Approvals.list(id)),
    approval: ({ params }) =>
      authorized((id) => Approvals.list(id, params.id).pipe(Effect.flatMap((rows) => found(rows[0])))),
    approve: ({ params, payload }) => authorized((id) => Approvals.decide(params.id, id, payload.digest, "approve")),
    reject: ({ params, payload }) => authorized((id) => Approvals.decide(params.id, id, payload.digest, "reject"))
  }))
  return { group: operations, layer }
}
