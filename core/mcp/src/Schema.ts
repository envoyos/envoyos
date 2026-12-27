/**
 * Token digests, immutable delegations, session ownership and redacted MCP activity.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { bindings } from "@envoyos/integrations/Schema"
import { McpRegistration } from "@envoyos/protocol/Mcp"
import type { BindingId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import { runs } from "@envoyos/workflows/Schema"
import { boolean, index, integer, jsonb, pgSchema, primaryKey, text, uuid } from "drizzle-orm/pg-core"

/**
 * Shared PostgreSQL namespace for scoped MCP access.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mcp = pgSchema("mcp")

/**
 * OAuth grants retain only credential digests. Each client is confined to one deployment and its approved app scopes.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const clients = mcp.table("clients", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  name: text().notNull(),
  scopes: jsonb().$type<typeof McpRegistration.Type.scopes>().notNull(),
  // Names of EnvoyOS's own read-only tools. They belong to no app, so they are not a scope.
  system: jsonb().$type<typeof McpRegistration.Type.system>().notNull().default([]),
  changes: text({ enum: McpRegistration.fields.changes.literals }).notNull().default("ask"),
  discovery: text({ enum: McpRegistration.fields.discovery.literals }).notNull(),
  audience: text().notNull(),
  clientId: text("client_id").notNull(),
  redirect: text().notNull(),
  ongoing: boolean().notNull(),
  challenge: text().notNull(),
  code: text().unique(),
  // The spent code digest stays so a replayed code finds its grant and revokes it.
  codeSpent: boolean("code_spent").notNull().default(false),
  digest: text().unique(),
  accessExpires: epochMillis("access_expires"),
  lastUsed: epochMillis("last_used"),

  created: epochMillis().notNull(),
  expires: epochMillis().notNull(),
  revoked: boolean().notNull().default(false),
  window: epochMillis().notNull(),
  requests: integer().notNull().default(0)
}, (table) => [
  index("mcp_owner").on(table.owner),
  oneOf("clients_changes", table.changes, McpRegistration.fields.changes.literals),
  oneOf("clients_discovery", table.discovery, McpRegistration.fields.discovery.literals)
])

/**
 * A binding revision fixes the connection, target and environment chosen by the owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grants = mcp.table("grants", {
  client: uuid().notNull().references(() => clients.id, { onDelete: "cascade" }),
  app: text().notNull(),
  binding: uuid().notNull().references(() => bindings.id, { onDelete: "cascade" }).$type<BindingId>(),
  revision: integer().notNull(),
  operation: text().notNull(),
  target: text().notNull()
}, (table) => [
  primaryKey({ columns: [table.client, table.binding, table.operation] }),
  index("grants_binding").on(table.binding)
])

/**
 * Session handles remain private even in the owner activity view.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessions = mcp.table("sessions", {
  id: generatedId(),
  digest: text().notNull().unique(),
  client: uuid().notNull().references(() => clients.id, { onDelete: "cascade" }),
  started: epochMillis().notNull(),
  expires: epochMillis().notNull(),
  closed: boolean().notNull().default(false)
}, (table) => [index("mcp_session_client").on(table.client)])

/**
 * Audit metadata excludes arguments, bearer tokens and returned content. `run` is set when the call waited for the
 * owner. While such a row is `pending`, the client can still collect that run's result, once.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const invocations = mcp.table(
  "invocations",
  {
    id: generatedId(),
    client: uuid().notNull().references(() => clients.id, { onDelete: "cascade" }),
    operation: text().notNull(),
    binding: uuid().references(() => bindings.id, { onDelete: "set null" }).$type<BindingId>(),
    run: uuid().references(() => runs.id, { onDelete: "set null" }).$type<RunId>(),
    state: text().notNull(),
    trace: text().notNull(),
    started: epochMillis().notNull()
  },
  (
    table
  ) => [
    index("mcp_activity_client").on(table.client, table.started),
    index("invocations_started").on(table.started),
    index("invocations_binding").on(table.binding),
    index("invocations_run").on(table.run)
  ]
)

/**
 * Pending consent requests, keyed by the digest of their single-use handle.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const requests = mcp.table("requests", {
  digest: text().primaryKey(),
  audience: text().notNull(),
  clientId: text("client_id").notNull(),
  name: text().notNull(),
  redirect: text().notNull(),
  state: text(),
  challenge: text().notNull(),
  expires: epochMillis().notNull()
}, (t) => [index("mcp_request_expiry").on(t.expires)])

/**
 * Refresh token digests per client. A spent token stays so its reuse can revoke the grant. `replay` holds the pair
 * its rotation issued, sealed with a key only the spent token derives, until `replayExpires`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const refreshTokens = mcp.table("refresh_tokens", {
  digest: text().primaryKey(),
  client: uuid().notNull().references(() => clients.id, { onDelete: "cascade" }),
  spent: boolean().notNull().default(false),
  // When the token was rotated. Retention drops a spent token once it is older than the grant's idle lifetime.
  spentAt: epochMillis("spent_at"),
  replay: text(),
  replayExpires: epochMillis("replay_expires")
}, (t) => [index("mcp_refresh_client").on(t.client)])

/**
 * Program identity remains pinned after encrypted checkpoints expire.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const programs = mcp.table("programs", {
  key: text().primaryKey(),
  digest: text().notNull(),
  expires: epochMillis().notNull()
})
