/**
 * Provider accounts, scoped grants, execution receipts and incremental sync checkpoints.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { vault } from "@envoyos/identity/Schema"
import type { environment } from "@envoyos/protocol/Integrations"
import { bigint, boolean, index, integer, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import type { Operation } from "./providers/Contract.ts"

/**
 * Integrations share the application database and its transaction boundaries.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const integrations = pgSchema("integrations")

const id = () => uuid().primaryKey().defaultRandom()

const time = (name: string) => bigint(name, { mode: "number" })

const owner = () => uuid().notNull()

const revision = () => integer().notNull().default(1)

const provider = () => text().$type<Operation["provider"]>().notNull()

/**
 * A revision changes when consent or identity changes, independently of routine refresh.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connections = integrations.table("connections", {
  id: id(),
  owner: owner(),
  provider: provider(),
  origin: text().notNull(),
  subject: text().notNull(),
  label: text().notNull(),
  description: text().notNull().default(""),
  credential: uuid().notNull().references(() => vault.id),
  scopes: text().array().notNull(),
  revision: revision(),
  state: text().notNull().default("active"),
  expires: time("expires"),
  lastUsed: time("last_used"),
  checked: time("checked"),
  health: text().notNull().default("healthy"),
  revocation: text(),
  failures: integer().notNull().default(0),
  cooldown: time("cooldown")
}, (t) => [index("account_subject").on(t.owner, t.provider, t.origin, t.subject)])

const connection = () => uuid().notNull().references(() => connections.id)

/**
 * Short-lived one-use OAuth states tied to an owner session and exact callback.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const authorizations = integrations.table("authorizations", {
  state: text().primaryKey(),
  owner: owner(),
  session: text().notNull(),
  callback: text().notNull(),
  label: text().notNull(),
  reconnect: uuid().references(() => connections.id),
  revision: integer(),
  expires: time("expires").notNull()
})

/**
 * Targets verified by a provider, partitioned by account and resource kind.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const targets = integrations.table("targets", {
  connection: connection(),
  revision: integer().notNull(),
  kind: text().notNull(),
  target: text().notNull(),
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
  id: id(),
  owner: owner(),
  app: text().notNull(),
  slot: text().notNull(),
  environment: text().$type<typeof environment.Type>().notNull(),
  connection: connection(),
  connectionRevision: integer("connection_revision").notNull(),
  kind: text().notNull(),
  target: text().notNull(),
  revision: revision(),
  active: boolean().notNull().default(true)
}, (t) => [uniqueIndex("binding_slot").on(t.owner, t.app, t.environment, t.slot)])

const binding = () => uuid().notNull().references(() => bindings.id)

/**
 * Revocation and replacement advance the binding revision in the same transaction.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const grants = integrations.table("grants", {
  binding: binding(),
  operation: text().notNull(),
  principal: uuid().notNull(),
  revision: revision(),
  active: boolean().notNull().default(true)
}, (t) => [primaryKey({ columns: [t.binding, t.operation, t.principal] })])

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
    id: id(),
    owner: owner(),
    app: text().notNull(),
    binding: binding(),
    revision: integer().notNull(),
    connection: connection(),
    target: text().notNull(),
    operation: text().notNull(),
    key: text().notNull(),
    digest: text().notNull(),
    state: text().notNull(),
    source: text().notNull(),
    started: time("started").notNull(),
    updated: time("updated").notNull(),
    trace: text().notNull(),
    attempts: integer().notNull().default(0),
    reason: text(),
    approvedBy: uuid()
  },
  (t) => [
    uniqueIndex("execution_key").on(t.owner, t.app, t.key),
    index("execution_budget").on(t.connection, t.updated),
    index("execution_history").on(t.owner, t.started)
  ]
)

/**
 * Each page belongs to an immutable binding revision. Inputs and cursors use encrypted references.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const syncs = integrations.table("syncs", {
  id: id(),
  owner: owner(),
  binding: binding(),
  revision: integer().notNull(),
  operation: text().notNull(),
  input: uuid().notNull(),
  cursor: uuid(),
  result: uuid(),
  interval: integer().notNull(),
  due: time("due").notNull(),
  generation: integer().notNull().default(0),
  pages: integer().notNull().default(0),
  state: text().notNull(),
  lastSuccess: time("last_success"),
  reason: text()
}, (t) => [index("sync_due").on(t.state, t.due), uniqueIndex("sync_binding").on(t.binding, t.revision, t.operation)])
