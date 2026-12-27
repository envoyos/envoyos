/**
 * MCP clients, their grants and sessions, the app catalogue and invocation history.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Changes, McpRegistration } from "@envoyos/protocol/Mcp"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"

// Each list is a named part of the MCP resource, so a write refetches only the parts it changes.
const keys = {
  catalogue: queryKeys.mcp.detail("catalogue"),
  clients: queryKeys.mcp.detail("clients"),
  grants: queryKeys.mcp.detail("grants"),
  sessions: queryKeys.mcp.detail("sessions"),
  history: queryKeys.mcp.detail("history")
}

const changed = (...parts: ReadonlyArray<keyof typeof keys>) => parts.flatMap((part) => queryKeys.mcp.changed(part))

/**
 * The tools, prompts, resources, skills and setup steps installed apps expose.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpCatalogueAtom = EnvoyosApiClient.query("mcp", "catalogue", {
  reactivityKeys: keys.catalogue,
  timeToLive: "1 minute"
})

/**
 * Every MCP client the owner approved, revoked ones included.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpClientsAtom = EnvoyosApiClient.query("mcp", "clients", {
  reactivityKeys: keys.clients,
  timeToLive: "1 minute"
})

/**
 * Integration operations granted to MCP clients.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpGrantsAtom = EnvoyosApiClient.query("mcp", "grants", {
  reactivityKeys: keys.grants,
  timeToLive: "1 minute"
})

/**
 * The newest 100 open and closed MCP sessions. The server pages older ones with a cursor.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpSessionsAtom = Atom.mapResult(
  EnvoyosApiClient.query("mcp", "sessions", { query: {}, reactivityKeys: keys.sessions, timeToLive: "1 minute" }),
  (page) => page.items
)

/**
 * The newest 100 MCP tool invocations. The server pages older ones with a cursor.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpHistoryAtom = Atom.mapResult(
  EnvoyosApiClient.query("mcp", "history", { query: {}, reactivityKeys: keys.history, timeToLive: "1 minute" }),
  (page) => page.items
)

/**
 * One pending client authorization request. It is read once per consent screen and never cached.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const consentRequestAtom = Atom.family((request: typeof McpRegistration.Type["request"]) =>
  EnvoyosApiClient.query("mcp", "request", { params: { request } }).pipe(Atom.setIdleTTL(0))
)

/**
 * The owner's answer to a client authorization request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Consent =
  | { readonly decision: "approve"; readonly registration: typeof McpRegistration.Type }
  | { readonly decision: "deny"; readonly request: typeof McpRegistration.Type["request"] }

/**
 * Approve or deny a client authorization request. Resolves with the client's redirect. Approval adds a client and
 * its grants.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const consentMcp = EnvoyosApiClient.runtime.fn<Consent>()(
  Effect.fnUntraced(function*(consent) {
    const client = yield* EnvoyosApiClient

    return consent.decision === "deny"
      ? yield* client.mcp.deny({ payload: { request: consent.request } }).pipe(endpointWrite([]))
      : yield* client.mcp.approve({ payload: consent.registration }).pipe(
        endpointWrite(changed("clients", "grants"))
      )
  })
).pipe(Atom.setIdleTTL(0))

/**
 * Let one client make changes on its own, or make it ask first.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const setClientChanges = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<typeof Changes.Type>()(
    Effect.fnUntraced(function*(changes) {
      const client = yield* EnvoyosApiClient

      return yield* client.mcp.changes({ params: { id }, payload: { changes } }).pipe(
        endpointWrite(changed("clients"))
      )
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Revoke one client. Its sessions close with it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeClient = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.mcp.revoke({ params: { id } }).pipe(endpointWrite(changed("clients", "sessions")))
    })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Close one session.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const closeSession = Atom.family((id: typeof Uuid.Type) =>
  EnvoyosApiClient.runtime.fn<void>()(
    Effect.fnUntraced(function*() {
      const client = yield* EnvoyosApiClient

      return yield* client.mcp.close({ params: { id } }).pipe(endpointWrite(changed("sessions")))
    })
  ).pipe(Atom.setIdleTTL(0))
)
