/**
 * Agent policies, durable checkpoints and redacted execution history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, microdollars, oneOf } from "@envoyos/database/Columns"
import { outbox } from "@envoyos/events/Schema"
import { vault } from "@envoyos/identity/Schema"
import { executions } from "@envoyos/integrations/Schema"
import { type Definition, type Grant, RunStatus } from "@envoyos/protocol/Agents"
import { Environment } from "@envoyos/protocol/Integrations"
import type { AgentId, AgentRunId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import { runs as calls } from "@envoyos/workflows/Schema"
import { sql } from "drizzle-orm"
import {
  type AnyPgColumn,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  unique,
  uuid
} from "drizzle-orm/pg-core"

/**
 * Storage shared by the agent runtime and its instruction library.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const agents = pgSchema("agents")

/**
 * What a checkpoint recorded: a model turn, a tool call, a wait for approval, a retry or a failure.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const stepKinds = ["model", "tool", "approval", "retry", "failure"] as const

/**
 * Owner emergency switch. Epoch changes invalidate pending work permanently.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const controls = agents.table("controls", {
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().primaryKey().$type<OwnerId>(),
  pausedApps: text("paused_apps").array().notNull().default([]),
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
  id: uuid().notNull().$type<AgentId>(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  environment: text().$type<typeof Environment.Type>().notNull(),
  app: text().notNull(),
  revision: integer().notNull(),
  active: boolean().notNull(),
  policy: jsonb().$type<typeof Definition.Type>().notNull(),
  created: epochMillis().notNull(),
  next: epochMillis(),
  eventAfter: epochMillis("event_after"),
  // No foreign key: a cursor into the outbox, which retention prunes independently.
  lastEvent: uuid("last_event")
}, (table) => [
  primaryKey({ columns: [table.id, table.revision] }),
  index("agent_owner").on(table.owner, table.app, table.active),
  index("agent_wake").on(table.next),
  // Every published event looks up the active agents of its app that wait for its name.
  index("agent_event").on(table.app, sql`(${table.policy}->>'event')`).where(sql`${table.active}`),
  oneOf("definitions_environment", table.environment, Environment.literals)
])

/**
 * Matching events await admission by the exact policy revision active at publication.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pendingEvents = agents.table("pending_events", {
  agent: uuid().notNull().$type<AgentId>(),
  revision: integer().notNull(),
  occurred: epochMillis().notNull(),
  event: uuid().notNull().references(() => outbox.id, { onDelete: "cascade" }),
  // Failed admissions of this event so far. The fifth parks the agent for review.
  attempts: integer().notNull().default(0),
  // A failed event waits until this time, and later events of the agent go first.
  retryAt: epochMillis("retry_at")
}, (table) => [
  primaryKey({ columns: [table.agent, table.revision, table.occurred, table.event] }),
  foreignKey({ columns: [table.agent, table.revision], foreignColumns: [definitions.id, definitions.revision] }),
  index("agent_pending_event").on(table.event)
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
  id: uuid().primaryKey().$type<AgentRunId>(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  environment: text().$type<typeof Environment.Type>().notNull(),
  app: text().notNull(),
  agent: uuid().notNull().$type<AgentId>(),
  revision: integer().notNull(),
  grants: jsonb().$type<ReadonlyArray<typeof Grant.Type>>().notNull(),
  pins: jsonb().$type<Record<string, number>>().notNull(),
  epoch: integer().notNull(),
  parent: uuid().$type<AgentRunId>().references((): AnyPgColumn => runs.id, { onDelete: "set null" }),
  position: integer().notNull().default(0),
  key: text().notNull(),
  digest: text().notNull(),
  status: text().$type<typeof RunStatus.Type>().notNull(),
  generation: integer().notNull().default(0),
  turn: integer().notNull().default(0),
  calls: integer().notNull().default(0),
  cost: microdollars().notNull().default(0),
  budget: microdollars().notNull(),
  // Triggers.expire clears the reference before it deletes the vault row.
  state: uuid().references(() => vault.id),
  // The integration execution the run waits on or failed with.
  receipt: uuid().references(() => executions.id, { onDelete: "set null" }),
  // The provided-operation run the agent waits on or failed with.
  call: uuid().$type<RunId>().references(() => calls.id, { onDelete: "set null" }),
  reason: text(),
  due: epochMillis().notNull(),
  created: epochMillis().notNull(),
  updated: epochMillis().notNull(),
  deadline: epochMillis().notNull(),
  expires: epochMillis().notNull()
}, (table) => [
  unique().on(table.owner, table.environment, table.app, table.key),
  // Definitions are immutable revisions that are never deleted.
  foreignKey({ columns: [table.agent, table.revision], foreignColumns: [definitions.id, definitions.revision] }),
  index("agent_queue").on(table.status, table.due),
  index("agent_children").on(table.parent),
  index("agent_runs_agent").on(table.agent, table.revision),
  index("agent_runs_state").on(table.state),
  index("agent_runs_receipt").on(table.receipt),
  index("agent_runs_call").on(table.call),
  index("agent_history").on(table.owner, table.created),
  // Expiry looks only at runs that still hold sealed state. Released runs keep their row until retention, and would
  // otherwise fill the front of a plain index on expires.
  index("agent_runs_sealed").on(table.expires).where(sql`${table.state} IS NOT NULL`),
  oneOf("runs_environment", table.environment, Environment.literals),
  oneOf("runs_status", table.status, RunStatus.literals)
])

/**
 * A checkpoint records a result reference, never the prompt or tool arguments.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const steps = agents.table("steps", {
  run: uuid().notNull().$type<AgentRunId>().references(() => runs.id, { onDelete: "cascade" }),
  generation: integer().notNull(),
  kind: text({ enum: stepKinds }).notNull(),
  operation: text(),
  // No foreign key: a model step names an AI request, and a tool step an integration execution or a provider run.
  reference: uuid(),
  created: epochMillis().notNull()
}, (table) => [primaryKey({ columns: [table.run, table.generation] }), oneOf("steps_kind", table.kind, stepKinds)])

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
