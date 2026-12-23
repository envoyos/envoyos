/**
 * Provider accounts, scoped grants, execution receipts and incremental sync checkpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { vault } from "@envoyos/identity/Schema"
import { type BindingPolicy, Environment, ToolPackage, ToolRelease } from "@envoyos/protocol/Integrations"
import type { Route } from "@envoyos/protocol/OpenApi"
import type { BindingId, OwnerId, ReceiptId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { providers } from "./providers/Contract.ts"

/**
 * Integrations share the application database and its transaction boundaries.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const integrations = pgSchema("integrations")

/**
 * Every state of a connection setup ticket.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const setupStates = ["pending", "approved", "denied"] as const

/**
 * Requests from an installation to connect an account to one of its manifest slots. Each is pending until the owner
 * approves or denies it, or it expires.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const setups = integrations.table("setups", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  app: uuid().notNull().references(() => installations.id, { onDelete: "cascade" }),
  revision: integer().notNull(),
  slot: text().notNull(),
  expires: epochMillis().notNull(),
  state: text({ enum: setupStates }).notNull().default("pending")
}, (t) => [index("setups_app").on(t.app), oneOf("setups_state", t.state, setupStates)])

/**
 * Every state of a connected account. `reauthorize` keeps the row until the owner consents again. Recovery holds an
 * account as `quarantined` until the owner releases it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connectionStates = ["active", "reauthorize", "quarantined", "disconnected"] as const

/**
 * The last known health of a connected account. `unchecked` waits for the first probe of an imported API.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connectionHealth = ["healthy", "unchecked", "degraded", "consent"] as const

/**
 * An imported OpenAPI route as a connection stores it. `format` versions the stored JSON, so a later release can tell
 * which shape a deployed row holds.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type StoredRoute = Route & { readonly format: 1 }

/**
 * A revision changes when consent or identity changes, independently of routine refresh.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connections = integrations.table("connections", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  provider: text({ enum: providers }).notNull(),
  origin: text().notNull(),
  oauthClient: uuid("oauth_client").references(() => apiClients.id, { onDelete: "set null" }),
  routes: jsonb().$type<ReadonlyArray<StoredRoute>>(),
  subject: text().notNull(),
  label: text().notNull(),
  description: text().notNull().default(""),
  credential: uuid().notNull().references(() => vault.id),
  scopes: text().array().notNull(),
  revision: integer().notNull().default(1),
  state: text({ enum: connectionStates }).notNull().default("active"),
  expires: epochMillis(),
  refreshUntil: epochMillis("refresh_until"),
  lastUsed: epochMillis("last_used"),
  checked: epochMillis(),
  health: text({ enum: connectionHealth }).notNull().default("healthy"),
  revocation: text(),
  failures: integer().notNull().default(0),
  cooldown: epochMillis()
}, (t) => [
  index("account_subject").on(t.owner, t.provider, t.origin, t.subject),
  index("connections_credential").on(t.credential),
  index("connections_oauth_client").on(t.oauthClient),
  oneOf("connections_provider", t.provider, providers),
  oneOf("connections_state", t.state, connectionStates),
  oneOf("connections_health", t.health, connectionHealth)
])

/**
 * Short-lived one-use OAuth states tied to an owner session and exact callback.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const authorizations = integrations.table("authorizations", {
  imported: jsonb().$type<{ client: string; routes: ReadonlyArray<Route>; scopes: ReadonlyArray<string> }>(),
  state: text().primaryKey(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  // The PKCE verifier. The row lives five minutes and is deleted by its callback.
  verifier: text().notNull(),
  callback: text().notNull(),
  label: text().notNull(),
  reconnect: uuid().references(() => connections.id),
  revision: integer(),
  expires: epochMillis().notNull()
}, (t) => [index("authorizations_reconnect").on(t.reconnect)])

/**
 * Sealed OAuth client registrations for imported APIs, kept per owner and callback.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const apiClients = integrations.table("api_clients", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  callback: text().notNull(),
  credential: uuid().notNull().references(() => vault.id),
  created: epochMillis().notNull()
}, (t) => [index("api_client_owner").on(t.owner, t.callback), index("api_clients_credential").on(t.credential)])

/**
 * Targets verified by a provider, partitioned by account and resource kind.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const targets = integrations.table("targets", {
  connection: uuid().notNull().references(() => connections.id),
  revision: integer().notNull(),
  kind: text().notNull(),
  target: text().notNull(),
  appAuthorized: boolean("app_authorized").notNull().default(false),
  label: text().notNull()
}, (t) => [primaryKey({ columns: [t.connection, t.kind, t.target] })])

/**
 * One named slot pins a single account and remote target in one environment.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const bindings = integrations.table("bindings", {
  id: generatedId<BindingId>(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  app: text().notNull(),
  slot: text().notNull(),
  environment: text().$type<typeof Environment.Type>().notNull(),
  connection: uuid().notNull().references(() => connections.id),
  installationRevision: integer("installation_revision"),
  connectionRevision: integer("connection_revision").notNull(),
  policy: jsonb().$type<typeof BindingPolicy.Type>().notNull().default({}),
  kind: text().notNull(),
  target: text().notNull(),
  revision: integer().notNull().default(1),
  active: boolean().notNull().default(true)
}, (t) => [
  uniqueIndex("binding_slot").on(t.owner, t.app, t.environment, t.slot),
  index("bindings_connection").on(t.connection),
  oneOf("bindings_environment", t.environment, Environment.literals)
])

/**
 * Per-slot usage survives grant edits and counts each admitted provider attempt once.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const callWindows = integrations.table("call_windows", {
  binding: uuid().primaryKey().references(() => bindings.id, { onDelete: "cascade" }).$type<BindingId>(),
  day: integer().notNull(),
  calls: integer().notNull()
})

/**
 * Revocation and replacement advance the binding revision in the same transaction.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grants = integrations.table("grants", {
  binding: uuid().notNull().references(() => bindings.id).$type<BindingId>(),
  operation: text().notNull(),
  // No foreign key: the principal is the owner, whose singleton row is never deleted.
  principal: uuid().notNull().$type<OwnerId>(),
  revision: integer().notNull().default(1),
  active: boolean().notNull().default(true)
}, (t) => [primaryKey({ columns: [t.binding, t.operation, t.principal] })])

/**
 * Execution states that can still change without the owner. Retention keeps these receipts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const unfinishedExecutionStates = ["pending", "approved", "running"] as const

/**
 * Every state of an execution receipt. `unknown` waits for the owner to reconcile a write whose outcome is uncertain.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionStates = [
  ...unfinishedExecutionStates,
  "completed",
  "rejected",
  "expired",
  "failed",
  "unknown"
] as const

/**
 * Who started an execution.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executionSources = ["app", "sync", "owner", "agent", "mcp", "workflow", "program"] as const

/**
 * Redacted receipts pin the request digest before a network call. Results stay out of history.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const executions = integrations.table(
  "executions",
  {
    id: generatedId<ReceiptId>(),
    // No foreign key: the singleton owner row is never deleted.
    owner: uuid().notNull().$type<OwnerId>(),
    app: text().notNull(),
    binding: uuid().notNull().references(() => bindings.id).$type<BindingId>(),
    revision: integer().notNull(),
    connection: uuid().notNull().references(() => connections.id),
    target: text().notNull(),
    operation: text().notNull(),
    key: text().notNull(),
    digest: text().notNull(),
    state: text({ enum: executionStates }).notNull(),
    source: text({ enum: executionSources }).notNull(),
    started: epochMillis().notNull(),
    updated: epochMillis().notNull(),
    trace: text().notNull(),
    attempts: integer().notNull().default(0),
    reason: text(),
    // No foreign key: only the owner approves, and the singleton owner row is never deleted.
    approvedBy: uuid("approved_by")
  },
  (t) => [
    uniqueIndex("execution_key").on(t.owner, t.app, t.key),
    index("execution_budget").on(t.connection, t.updated),
    index("execution_history").on(t.owner, t.started),
    index("executions_binding").on(t.binding),
    index("executions_finished").on(t.updated).where(
      sql`${t.state} NOT IN (${sql.raw(unfinishedExecutionStates.map((state) => `'${state}'`).join(", "))})`
    ),
    oneOf("executions_state", t.state, executionStates),
    oneOf("executions_source", t.source, executionSources)
  ]
)

/**
 * Every state of a sync. `blocked` waits for the owner to review the binding or the page size.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const syncStates = ["ready", "running", "blocked", "paused"] as const

/**
 * Each page belongs to an immutable binding revision. Inputs and cursors use encrypted references. `failures` counts
 * consecutive failed pages and sets the backoff.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const syncs = integrations.table("syncs", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  binding: uuid().notNull().references(() => bindings.id).$type<BindingId>(),
  revision: integer().notNull(),
  operation: text().notNull(),
  input: uuid().notNull().references(() => vault.id),
  cursor: uuid().references(() => vault.id),
  result: uuid().references(() => vault.id),
  interval: integer().notNull(),
  due: epochMillis().notNull(),
  generation: integer().notNull().default(0),
  pages: integer().notNull().default(0),
  state: text({ enum: syncStates }).notNull(),
  lastSuccess: epochMillis("last_success"),
  reason: text(),
  failures: integer().notNull().default(0)
}, (t) => [
  index("sync_due").on(t.state, t.due),
  uniqueIndex("sync_binding").on(t.binding, t.revision, t.operation),
  index("syncs_input").on(t.input),
  index("syncs_cursor").on(t.cursor),
  index("syncs_result").on(t.result),
  oneOf("syncs_state", t.state, syncStates)
])

/**
 * Release history pins the first approved publisher and each version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const toolPackages = integrations.table("tool_packages", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  slug: text().notNull(),
  version: integer().notNull(),
  publisher: text().notNull(),
  digest: text().notNull(),
  format: text().notNull(),
  host: text().notNull(),
  tools: jsonb().$type<typeof ToolPackage.Type.tools>().notNull(),
  state: text({ enum: ToolPackage.fields.state.literals }).notNull().default("draft"),
  deployed: boolean().default(false).notNull(),
  created: epochMillis().notNull()
}, (t) => [
  uniqueIndex("tool_package_digest").on(t.owner, t.digest),
  oneOf("tool_packages_state", t.state, ToolPackage.fields.state.literals),
  // A package is activated from a signed release, so its format is the release's.
  oneOf("tool_packages_format", t.format, ToolRelease.fields.format.literals)
])
