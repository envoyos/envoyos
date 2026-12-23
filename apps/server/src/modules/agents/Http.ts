/**
 * Owner policy changes and app-scoped execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Definitions from "@envoyos/agents/Definitions"
import * as Operations from "@envoyos/agents/Operations"
import * as Runs from "@envoyos/agents/Runs"
import { agents, forApplication } from "@envoyos/api/Agents"
import { listActive } from "@envoyos/applications/Registry"
import { CurrentActor } from "@envoyos/identity/Contract"
import type { Principal } from "@envoyos/integrations/Authority"
import { Forbidden, Unauthorized } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { transact } from "../../platform/http/Request.ts"
import * as IntegrationsFailure from "../integrations/Failure.ts"
import { ownerPrincipal } from "../integrations/Principal.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"

const failed = Failure.declare((error) => IntegrationsFailure.integration(error) ?? WorkflowsFailure.job(error))

const authorized = (apps: ReadonlyArray<string>) => <A, E, R>(work: (actor: Principal) => Effect.Effect<A, E, R>) =>
  ownerPrincipal(apps).pipe(Effect.flatMap(work), failed)

/**
 * Only active installations with both execution grants may offer templates to the owner. Each lists the provided
 * operations its agents may be granted.
 * @internal
 */
export const setup = Effect.fnUntraced(function*() {
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()

  const installed = yield* listActive()
  const eligible = installed.filter((app) =>
    app.credential && !app.restoring && app.grants.includes("agents.run") && app.grants.includes("intelligence.use")
  )

  return yield* Effect.forEach(
    eligible,
    ({ id, release, grants }) =>
      Effect.map(Operations.offered(id), (operations) => ({
        id,
        name: release.manifest.name,
        installed: true,
        tools: grants.includes("connections.execute"),
        setup: grants.includes("connections.execute") && grants.includes("connections.list")
          ? release.manifest.connections?.map((item) => item.slot) ?? []
          : [],
        operations,
        templates: release.manifest.agents ?? []
      }))
  )
})

/**
 * System routes require the central owner's session.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const agentRoutes = (apps: ReadonlyArray<string>) => {
  const owner = authorized(apps)
  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(agents), "agents", (handlers) => handlers.handleAll({
    setup: () =>
      transact(apps, setup()).pipe(
        Effect.map((installed) => [
          ...installed,
          ...apps.map((id) => ({ id, name: id, installed: false, tools: true, templates: [] }))
        ]),
        failed
      ),
    list: () => owner((actor) => Runs.list(actor)),
    configure: ({ payload }) => owner((actor) => Definitions.save(actor, payload)),
    revoke: ({ params, payload }) => owner((actor) => Definitions.revoke(actor, params.id, payload.revision)),
    stop: ({ payload }) => owner((actor) => Runs.stop(actor, payload.paused, payload.app)),
    history: ({ query }) => owner((actor) => Runs.history(actor, undefined, query.before)),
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
  const owner = authorized(apps)
  const group = forApplication(app)
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(group),
    group.identifier,
    (handlers) => handlers.handleAll({
      list: () => owner((actor) => Runs.list(actor, app)),
      run: ({ params, payload }) => owner((actor) => Runs.submit(actor, app, params.id, payload)),
      history: ({ query }) => owner((actor) => Runs.history(actor, app, query.before)),
      inspect: ({ params }) => owner((actor) => Runs.inspect(actor, params.id, app)),
      cancel: ({ params }) => owner((actor) => Runs.cancel(actor, params.id, app))
    })
  )

  return { group, layer }
}
