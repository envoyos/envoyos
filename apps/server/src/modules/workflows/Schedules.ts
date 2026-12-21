/**
 * Owner scheduling operations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { schedules as group } from "@envoyos/api/Schedules"
import { Forbidden } from "@envoyos/sdk/Errors"
import { type OwnerId, Uuid } from "@envoyos/sdk/Identifiers"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { change, create, history, list, trigger } from "@envoyos/workflows/Schedules"
import { preview } from "@envoyos/workflows/scheduling/Recurrence"
import { Clock, Effect, Schema } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { currentOwner } from "../../platform/http/Request.ts"
import * as WorkflowsFailure from "./Failure.ts"

const installed = Schema.is(Uuid)

const json = Schema.decodeUnknownEffect(Schema.Json)

// The input column holds what the owner saved. Decoding it here keeps the wire type without a cast.
const schedule = <Row extends { readonly input: unknown }>(row: Row) =>
  Effect.map(json(row.input), (input) => ({ ...row, input }))

/**
 * Builds owner schedule routes and checks target applications before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const schedules = (apps: ReadonlyArray<string>) => {
  const owner = <A, E, R>(work: (id: OwnerId) => Effect.Effect<A, E, R>) =>
    Effect.flatMap(currentOwner, (actor) => work(actor.id)).pipe(Failure.declare(WorkflowsFailure.job))

  // A schedule targets the system, a configured app or an installation. Anything else is refused before dispatch.
  const target = (app: string) =>
    app === "system" || apps.includes(app) || installed(app) ? Effect.void : Effect.fail(new Forbidden())

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), "schedules", (h) =>
    h.handleAll({
      list: ({ query }) => owner((id) => Effect.flatMap(list(id, query.app), (rows) => Effect.forEach(rows, schedule))),
      history: ({ params }) => owner((id) => history(id, params.id)),
      preview: ({ payload }) =>
        owner(() => Effect.flatMap(Clock.currentTimeMillis, (now) => preview(payload.rule, now))),
      create: ({ payload }) =>
        owner((id) => target(payload.app).pipe(Effect.andThen(create(id, payload)), Effect.flatMap(schedule))),
      update: ({ params, payload }) =>
        owner((id) =>
          target(payload.app).pipe(
            Effect.andThen(change(id, params.id, payload.revision, payload)),
            Effect.flatMap(schedule)
          )
        ),
      pause: ({ params, payload }) =>
        owner((id) => Effect.flatMap(change(id, params.id, payload.revision, "pause"), schedule)),
      resume: ({ params, payload }) =>
        owner((id) => Effect.flatMap(change(id, params.id, payload.revision, "resume"), schedule)),
      remove: ({ params, payload }) =>
        owner((id) => Effect.flatMap(change(id, params.id, payload.revision, "delete"), schedule)),
      trigger: ({ params, payload }) =>
        owner((id) => trigger(id, params.id, payload.key, submitScheduled, apps).pipe(Effect.map((run) => ({ run }))))
    }))

  return { group, layer }
}
