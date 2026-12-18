/**
 * Owner policy changes and app-scoped execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Definitions from "@envoyos/agents/Definitions"
import * as Runs from "@envoyos/agents/Runs"
import { agents, forApplication } from "@envoyos/api/Agents"
import { listActive } from "@envoyos/applications/Registry"
import { type Call, denied, Unauthorized } from "@envoyos/identity/Contract"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import { ScheduleError } from "@envoyos/workflows/scheduling/Recurrence"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import { session } from "../identity/BrowserSession.ts"
import { availableApps } from "../integrations/Installed.ts"

const failure = (error: unknown) => {
  const respond = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))

  if (error instanceof Unauthorized) return respond(401, "Unauthorized")

  if (error instanceof IntegrationError || error instanceof ScheduleError) {
    switch (error.reason) {
      case "Limited":
        return respond(429, "Limited")
      case "Missing":
        return respond(404, "Missing")
      case "Invalid":
        return respond(400, "Invalid")
      case "Conflict":
        return respond(409, "Conflict")
      case "Denied":
        return respond(403, "Forbidden")
    }
  }

  return respond(503, "Unavailable")
}

const authorized =
  (apps: ReadonlyArray<string>, app: string) => <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
    session(apps, app, (call) => Effect.gen(function*() {
      if (call.actor?.kind !== "owner") return yield* denied
      const ids = yield* availableApps(call, apps)
      return { owner: call.actor.id, apps: ids, fresh: call.actor.fresh, trace: call.traceId }
    })).pipe(Effect.flatMap(work), Effect.catch(failure))

/**
 * Only active installations with both execution grants may offer templates to the owner.
 * @internal
 */
export const setup = Effect.fnUntraced(function*(call: Call) {
  if (call.actor?.kind !== "owner") return yield* denied

  const installed = yield* listActive(call)

  return installed.filter((app) =>
    app.credential && !app.restoring && app.grants.includes("agents.run") && app.grants.includes("intelligence.use")
  ).map(({ id, release, grants }) => ({
    id,
    name: release.manifest.name,
    installed: true,
    tools: grants.includes("connections.execute"),
    setup: grants.includes("connections.execute") && grants.includes("connections.list")
      ? release.manifest.connections?.map((item) => item.slot) ?? []
      : [],
    templates: release.manifest.agents ?? []
  }))
})

/**
 * System routes require the central owner's session.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const agentRoutes = (apps: ReadonlyArray<string>) => {
  const owner = authorized(apps, "system")
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(agents), "agents", (handlers) => handlers.handleAll({
    setup: () =>
      session(apps, "system", setup).pipe(
        Effect.map((installed) => [
          ...installed,
          ...apps.map((id) => ({ id, name: id, installed: false, tools: true, templates: [] }))
        ]),
        Effect.catch(failure)
      ),
    list: () => owner((actor) => Runs.list(actor)),
    configure: ({ payload }) => owner((actor) => Definitions.save(actor, payload)),
    revoke: ({ params, payload }) => owner((actor) => Definitions.revoke(actor, params.id, payload.revision)),
    stop: ({ payload }) => owner((actor) => Runs.stop(actor, payload.paused, payload.app)),
    history: () => owner((actor) => Runs.history(actor)),
    inspect: ({ params }) => owner((actor) => Runs.inspect(actor, params.id)),
    cancel: ({ params }) => owner((actor) => Runs.cancel(actor, params.id))
  }))

  return { group: agents, layer }
}

/**
 * Application routes take their app ID from server registration.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applicationAgents = (apps: ReadonlyArray<string>, app: string) => {
  const owner = authorized(apps, app)
  const id = "agents:" + app
  const group = forApplication(id).prefix(`/${app}`)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(group), id, (handlers) => handlers.handleAll({
    list: () => owner((actor) => Runs.list(actor, app)),
    run: ({ params, payload }) => owner((actor) => Runs.submit(actor, app, params.id, payload)),
    history: () => owner((actor) => Runs.history(actor, app)),
    inspect: ({ params }) => owner((actor) => Runs.inspect(actor, params.id, app)),
    cancel: ({ params }) => owner((actor) => Runs.cancel(actor, params.id, app))
  }))

  return { group, layer }
}
