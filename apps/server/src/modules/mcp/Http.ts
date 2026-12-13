/**
 * Browser owner controls and isolated MCP transport on the dedicated hostname.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { mcp } from "@envoyos/api/Mcp"
import { denied, Unauthorized } from "@envoyos/identity/Contract"
import { IntegrationError, type Principal } from "@envoyos/integrations/Authority"
import * as Clients from "@envoyos/mcp/Clients"
import { server } from "@envoyos/mcp/Server"
import { Effect, Layer } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { extensions } from "../Applications.ts"
import { session } from "../identity/BrowserSession.ts"
import { failure } from "../system/Access.ts"

const audience = (config: ServerConfig) => "https://mcp." + config.domain + config.suffix + "/mcp"

/**
 * Streamable HTTP is separate from owner JSON APIs and cookie authentication.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const endpoint = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const native = extensions(apps).flatMap((entry) => entry.mcp ? [entry.mcp.registrations] : [])
  return server(audience(config), apps, Layer.mergeAll(Layer.empty, ...native))
}

/**
 * Issues a new token only to a recently verified owner.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const mcpRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  const native = extensions(apps).filter((entry) => entry.mcp)
  const owner = <A, E, R>(work: (principal: Principal) => Effect.Effect<A, E, R>) =>
    session(apps, "system", (call) =>
      call.actor?.kind === "owner" ?
        Effect.succeed({ owner: call.actor.id, fresh: call.actor.fresh, trace: call.traceId, apps }) :
        denied).pipe(
        Effect.flatMap(work),
        Effect.catch((error) => failure(error instanceof IntegrationError ? new Unauthorized() : error))
      )

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(mcp), "mcp", (handlers) => handlers.handleAll({
    catalogue: () => owner(() => Effect.succeed(native.flatMap((entry) => entry.mcp?.catalogue ?? []))),
    clients: () => owner((actor) => Clients.list(actor.owner)),
    issue: ({ payload }) =>
      owner((actor) => Clients.issue(actor, audience(config), payload, native.map((entry) => entry.id))),
    revoke: ({ params }) => owner((actor) => Clients.revoke(actor, params.id, "client")),
    sessions: () => owner((actor) => Clients.sessions(actor.owner)),
    close: ({ params }) => owner((actor) => Clients.revoke(actor, params.id, "session")),
    grants: () => owner((actor) => Clients.grants(actor.owner)),
    history: () => owner((actor) => Clients.history(actor.owner))
  }))

  return { group: mcp, layer }
}
