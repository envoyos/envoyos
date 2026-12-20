/**
 * Immutable model revisions and the spending ledger. No prompt or model output is stored here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, microdollars } from "@envoyos/database/Columns"
import { vault } from "@envoyos/identity/Schema"
import type * as AI from "@envoyos/protocol/AI"
import type { environment } from "@envoyos/protocol/Integrations"
import { getTableColumns } from "drizzle-orm"
import { boolean, index, integer, jsonb, pgSchema, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

/**
 * Intelligence data shares the existing PostgreSQL transaction boundary.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ai = pgSchema("ai")

const scope = () => ({
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull(),
  environment: text().$type<typeof environment.Type>().notNull()
})

/**
 * Immutable model settings. Routing selects the latest revision per profile.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const profiles = ai.table("profiles", {
  ...scope(),
  id: generatedId(),
  name: text().notNull(),
  revision: integer().notNull(),
  current: boolean().notNull(),
  config: jsonb().$type<typeof AI.profile.Type>().notNull(),
  created: epochMillis().notNull()
}, (table) => [uniqueIndex("model_revision").on(table.owner, table.environment, table.name, table.revision)])

/**
 * Budget periods use UTC. Scope keys distinguish overlapping owner, app, agent and provider ceilings.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const limits = ai.table("limits", {
  ...scope(),
  id: generatedId(),
  key: text().notNull(),
  config: jsonb().$type<typeof AI.budget.Type>().notNull()
}, (table) => [uniqueIndex("budget_scope").on(table.owner, table.environment, table.key)])

/**
 * Each outbound attempt owns a reservation. Settlement updates that same row under a lock.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requests = ai.table("requests", {
  ...scope(),
  id: generatedId(),
  app: text().notNull(),
  key: text().notNull(),
  attempt: integer().notNull(),
  trace: text().notNull(),
  // No foreign keys: usage history outlives the agent, run and workflow that caused it.
  agent: text(),
  run: text(),
  workflow: text(),
  profile: text().notNull(),
  role: text(),
  revision: integer().notNull(),
  provider: text().$type<typeof AI.providers.Type>().notNull(),
  model: text().notNull(),
  mode: text().notNull(),
  state: text().notNull(),
  reason: text(),
  pricing: integer(),
  reserved: microdollars().notNull(),
  cost: microdollars(),
  estimated: integer().notNull(),
  input: integer(),
  cached: integer(),
  output: integer(),
  reasoning: integer(),
  tools: integer(),
  started: epochMillis().notNull(),
  first: epochMillis(),
  finished: epochMillis()
}, (table) => [
  uniqueIndex("invocation_attempt").on(table.owner, table.environment, table.app, table.key, table.attempt),
  index("usage_period").on(table.owner, table.environment, table.started),
  index("requests_finished").on(table.finished)
])

const { owner: _owner, environment: _environment, ...requestColumns } = getTableColumns(requests)

/**
 * The request columns an owner reads back, without the owner and environment scope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const requestRecord = requestColumns

/**
 * Optional owner labels for AI keys. The vault owns credentials and suspension.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const connections = ai.table("connections", {
  ...scope(),
  // A label has no meaning without the vault credential it names.
  id: uuid().primaryKey().references(() => vault.id, { onDelete: "cascade" }),
  name: text().notNull()
}, (table) => [uniqueIndex("connection_name").on(table.owner, table.environment, table.name)])
