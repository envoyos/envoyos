/**
 * Authenticated scheduling operations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { schedules as group } from "@envoyos/api/Schedules"
import { Unauthorized } from "@envoyos/identity/Contract"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { change, create, history, list, trigger } from "@envoyos/workflows/Schedules"
import { preview } from "@envoyos/workflows/scheduling/Recurrence"
import { Clock, Effect, Schema } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { owner } from "../system/Access.ts"

/**
 * Builds owner schedule routes and checks target applications before dispatch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const schedules = (apps: ReadonlyArray<string>) => {
  const authorized = owner(apps)
  const allowed = (app: string) =>
    app === "system" || apps.includes(app) || Schema.is(Schema.String.check(Schema.isUUID()))(app)

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), "schedules", (h) => h.handleAll({
    list: () => authorized(list),
    history: ({ params }) => authorized((id) => history(id, params.id)),
    preview: ({ payload }) =>
      authorized(() => Effect.flatMap(Clock.currentTimeMillis, (now) => preview(payload.rule, now))),
    create: ({ payload }) =>
      authorized((id) => allowed(payload.app) ? create(id, payload) : Effect.fail(new Unauthorized())),
    update: ({ params, payload }) =>
      authorized((id) =>
        allowed(payload.app) ? change(id, params.id, payload.revision, payload) : Effect.fail(new Unauthorized())
      ),
    pause: ({ params, payload }) => authorized((id) => change(id, params.id, payload.revision, "pause")),
    resume: ({ params, payload }) => authorized((id) => change(id, params.id, payload.revision, "resume")),
    remove: ({ params, payload }) => authorized((id) => change(id, params.id, payload.revision, "delete")),
    trigger: ({ params, payload }) =>
      authorized((id) =>
        trigger(id, params.id, payload.key, submitScheduled, apps).pipe(Effect.map((run) => ({ run })))
      )
  }))
  return { group, layer }
}
