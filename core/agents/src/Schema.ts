/**
 * Agent policies, durable checkpoints and redacted execution history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { definition, grant, status } from "@envoyos/protocol/Agents"
import type { environment } from "@envoyos/protocol/Integrations"
import { bigint, boolean, index, integer, jsonb, pgSchema, primaryKey, text, unique, uuid } from "drizzle-orm/pg-core"

/**
 * Storage shared by the agent runtime and its instruction library.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const agents = pgSchema("agents")

/**
 * Owner emergency switch. Epoch changes invalidate pending work permanently.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const controls = agents.table("controls", {
  owner: uuid().primaryKey(),
  paused: boolean().notNull().default(false),
  epoch: integer().notNull().default(1)
})

/**
 * Immutable policy content with one active revision per agent.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const definitions = agents.table("definitions", {
  id: uuid().notNull(),
  owner: uuid().notNull(),
  environment: text().$type<typeof environment.Type>().notNull(),
  app: text().notNull(),
  revision: integer().notNull(),
  active: boolean().notNull(),
  policy: jsonb().$type<typeof definition.Type>().notNull(),
  created: bigint({ mode: "number" }).notNull(),
  next: bigint({ mode: "number" }),
  eventAfter: bigint({ mode: "number" }),
  lastEvent: uuid()
}, (table) => [
  primaryKey({ columns: [table.id, table.revision] }),
  index("agent_owner").on(table.owner, table.app, table.active),
  index("agent_wake").on(table.next)
])

/**
 * A run carries immutable authority, a fenced worker lease and encrypted state reference.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const runs = agents.table("runs", {
  originatingSpan: text("originating_span"),
  id: uuid().primaryKey(),
  owner: uuid().notNull(),
  environment: text().$type<typeof environment.Type>().notNull(),
  app: text().notNull(),
  agent: uuid().notNull(),
  revision: integer().notNull(),
  grants: jsonb().$type<ReadonlyArray<typeof grant.Type>>().notNull(),
  pins: jsonb().$type<Record<string, number>>().notNull(),
  epoch: integer().notNull(),
  parent: uuid(),
  position: integer().notNull().default(0),
  key: text().notNull(),
  digest: text().notNull(),
  status: text().$type<typeof status.Type>().notNull(),
  generation: integer().notNull().default(0),
  turn: integer().notNull().default(0),
  calls: integer().notNull().default(0),
  cost: bigint({ mode: "number" }).notNull().default(0),
  budget: bigint({ mode: "number" }).notNull(),
  state: uuid(),
  receipt: uuid(),
  reason: text(),
  due: bigint({ mode: "number" }).notNull(),
  created: bigint({ mode: "number" }).notNull(),
  updated: bigint({ mode: "number" }).notNull(),
  deadline: bigint({ mode: "number" }).notNull(),
  expires: bigint({ mode: "number" }).notNull()
}, (table) => [
  unique().on(table.owner, table.environment, table.app, table.key),
  index("agent_queue").on(table.status, table.due),
  index("agent_children").on(table.parent),
  index("agent_history").on(table.owner, table.created),
  index("agent_retention").on(table.expires)
])

/**
 * A checkpoint records a result reference, never the prompt or tool arguments.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const steps = agents.table("steps", {
  run: uuid().notNull().references(() => runs.id),
  generation: integer().notNull(),
  kind: text().notNull(),
  operation: text(),
  reference: uuid(),
  created: bigint({ mode: "number" }).notNull()
}, (table) => [primaryKey({ columns: [table.run, table.generation] })])

/**
 * A durable execution and its lease.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Run = typeof runs.$inferSelect

/**
 * Versioned owner policy.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Definition = typeof definitions.$inferSelect
