/**
 * MCP clients, their grants and sessions, the app catalogue and invocation history.
 * @stability unstable
 * @since 0.0.1
 */
import { CatalogueItem, ConsentRequest, McpGrant } from "@envoyos/api/Mcp"
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { activity, client, type mcpRegistration, session } from "@envoyos/protocol/Mcp"
import type { Uuid } from "@envoyos/sdk/Identifiers"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"

// Each list is a named part of the MCP resource, so a write refetches only the parts it changes.
const keys = {
  catalogue: queryKeys.mcp.detail("catalogue"),
  clients: queryKeys.mcp.detail("clients"),
  grants: queryKeys.mcp.detail("grants"),
  sessions: queryKeys.mcp.detail("sessions"),
  history: queryKeys.mcp.detail("history")
}

const changed = (...parts: ReadonlyArray<keyof typeof keys>) => parts.flatMap((part) => queryKeys.mcp.changed(part))

// Preview keeps every MCP record in one fixture list, tagged by section.
const section = <S extends Schema.Top>(name: string, schema: S) => (preview: PreviewSource, get: Atom.AtomContext) =>
  preview.list(previewView("mcp"), get).pipe(
    Effect.map((rows) => rows.filter((row) => row.section === name)),
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(schema)))
  )

/**
 * The tools, prompts, resources, skills and setup steps installed apps expose.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpCatalogueAtom = previewQuery(
  EnvoyosApiClient.query("mcp", "catalogue", { reactivityKeys: keys.catalogue, timeToLive: "1 minute" }),
  (preview, get) =>
    preview.list(previewView("mcp"), get).pipe(
      Effect.map((rows) => rows.filter((row) => typeof row.kind === "string")),
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(CatalogueItem)))
    )
)

/**
 * Every MCP client the owner approved, revoked ones included.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpClientsAtom = previewQuery(
  EnvoyosApiClient.query("mcp", "clients", { reactivityKeys: keys.clients, timeToLive: "1 minute" }),
  section("Clients", client)
)

/**
 * Integration operations granted to MCP clients.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpGrantsAtom = previewQuery(
  EnvoyosApiClient.query("mcp", "grants", { reactivityKeys: keys.grants, timeToLive: "1 minute" }),
  section("Grants", McpGrant)
)

/**
 * Open and closed MCP sessions.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpSessionsAtom = previewQuery(
  EnvoyosApiClient.query("mcp", "sessions", { reactivityKeys: keys.sessions, timeToLive: "1 minute" }),
  section("Sessions", session)
)

/**
 * Recent MCP tool invocations.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const mcpHistoryAtom = previewQuery(
  EnvoyosApiClient.query("mcp", "history", { reactivityKeys: keys.history, timeToLive: "1 minute" }),
  section("Invocations", activity)
)

/**
 * One pending client authorization request. It is read once per consent screen and never cached.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const consentRequestAtom = Atom.family((request: typeof mcpRegistration.Type["request"]) =>
  previewQuery(
    EnvoyosApiClient.query("mcp", "request", { params: { request } }),
    () =>
      Schema.decodeUnknownEffect(ConsentRequest)({
        fresh: true,
        clientId: "envoyos-desktop",
        name: "Weekly review",
        redirect: "http://127.0.0.1:8123/callback"
      })
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * The owner's answer to a client authorization request.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Consent =
  | { readonly decision: "approve"; readonly registration: typeof mcpRegistration.Type }
  | { readonly decision: "deny"; readonly request: typeof mcpRegistration.Type["request"] }

/**
 * Approve or deny a client authorization request. Resolves with the client's redirect. Approval adds a client and
 * its grants.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const consentMcp = previewWrite(
  EnvoyosApiClient.runtime.fn<Consent>()(
    Effect.fnUntraced(function*(consent) {
      const client = yield* EnvoyosApiClient

      return consent.decision === "deny"
        ? yield* client.mcp.deny({ payload: { request: consent.request } }).pipe(endpointWrite([]))
        : yield* client.mcp.approve({ payload: consent.registration }).pipe(
          endpointWrite(changed("clients", "grants"))
        )
    })
  ),
  (consent, preview, get) =>
    preview.write("consentMcp")({
      row: consent.decision === "deny" ? { deny: true, request: consent.request } : consent.registration,
      params: { id: "" },
      key: "",
      value: ""
    }, get).pipe(
      Effect.tap(() => Effect.sync(() => get.refresh(mcpClientsAtom))),
      Effect.as({ redirect: "" })
    )
).pipe(Atom.setIdleTTL(0))

/**
 * Revoke one client. Its sessions close with it.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const revokeClient = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.mcp.revoke({ params: { id } }).pipe(endpointWrite(changed("clients", "sessions")))
      })
    ),
    (_, preview, get) =>
      preview.write("revokeClient")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(mcpClientsAtom))),
        Effect.as({ id })
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Close one session.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const closeSession = Atom.family((id: typeof Uuid.Type) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        return yield* client.mcp.close({ params: { id } }).pipe(endpointWrite(changed("sessions")))
      })
    ),
    (_, preview, get) =>
      preview.write("close")({ row: { id }, params: { id }, key: "", value: "" }, get).pipe(
        Effect.tap(() => Effect.sync(() => get.refresh(mcpSessionsAtom))),
        Effect.as({ id })
      )
  ).pipe(Atom.setIdleTTL(0))
)
