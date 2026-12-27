/**
 * Browser owner controls and isolated MCP transport on the dedicated hostname.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { mcp } from "@envoyos/api/Mcp"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { RequestContext } from "@envoyos/identity/Contract"
import type { Principal } from "@envoyos/integrations/Authority"
import { authorizationRoutes } from "@envoyos/mcp/Authorization"
import * as Clients from "@envoyos/mcp/Clients"
import { catalogue } from "@envoyos/mcp/Installed"
import { callback, pending } from "@envoyos/mcp/OAuth"
import { server } from "@envoyos/mcp/Server"
import { systemCatalogue } from "@envoyos/mcp/System"
import { Effect, Layer } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import * as Failure from "../../platform/http/Failure.ts"
import { currentOwner, transact } from "../../platform/http/Request.ts"
import * as IntegrationsFailure from "../integrations/Failure.ts"
import { availableApps } from "../integrations/Installed.ts"
import { systemReads } from "./SystemReads.ts"

const failed = Failure.declare(IntegrationsFailure.integration)

const audience = (config: ServerConfig) => config.branding.origins.mcp + "/mcp"

/**
 * Streamable HTTP is separate from owner JSON APIs and cookie authentication.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const endpoint = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  return Layer.merge(
    server(audience(config), apps, config.branding.origins.console).pipe(Layer.provide(systemReads(config))),
    authorizationRoutes(audience(config), config.branding.origins.console)
  )
}

/**
 * Serves the MCP client approvals and the tool catalogue to the owner.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const mcpRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  const owner = <A, E, R>(
    work: (principal: Principal & { tools: Effect.Success<ReturnType<typeof catalogue>> }) => Effect.Effect<A, E, R>
  ) =>
    Effect.gen(function*() {
      const { id, fresh } = yield* currentOwner

      return yield* transact(
        apps,
        Effect.gen(function*() {
          const tx = yield* CurrentTransaction
          const { traceId } = yield* RequestContext
          const active = yield* availableApps(apps)
          const tools = yield* catalogue(tx)

          return { owner: id, fresh, trace: traceId, apps: active, tools }
        })
      )
    }).pipe(Effect.flatMap(work), failed)

  const layer = HttpApiBuilder.group(HttpApi.make("workspace").add(mcp), "mcp", (handlers) => handlers.handleAll({
    catalogue: () =>
      owner(({ tools }) =>
        Effect.succeed([
          ...systemCatalogue,
          ...tools.map(({ name, access, description, kind, app, revision }) => ({
            name,
            access,
            description,
            kind,
            app,
            revision
          }))
        ])
      ),
    clients: () => owner((actor) => Clients.list(actor.owner)),
    request: ({ params }) => owner(() => Effect.gen(function*() {
      const db = yield* Database
      const { clientId, name, redirect } = yield* db.transaction((tx) =>
        pending(tx, audience(config), params.request, false)
      )
      return { clientId, name, redirect }
    })),
    approve: ({ payload }) => owner((actor) => Clients.approve(actor, audience(config), payload)),
    deny: ({ payload }) => owner(() => Effect.gen(function*() {
      const db = yield* Database
      return callback(yield* db.transaction((tx) => pending(tx, audience(config), payload.request, true)))
    })),
    changes: ({ params, payload }) => owner((actor) => Clients.setChanges(actor, params.id, payload.changes)),
    revoke: ({ params }) => owner((actor) => Clients.revoke(actor, params.id, "client")),
    sessions: ({ query }) => owner((actor) => Clients.sessions(actor.owner, query.before)),
    close: ({ params }) => owner((actor) => Clients.revoke(actor, params.id, "session")),
    grants: () => owner((actor) => Clients.grants(actor.owner)),
    history: ({ query }) => owner((actor) => Clients.history(actor.owner, query.before))
  }))

  return { group: mcp, layer }
}
