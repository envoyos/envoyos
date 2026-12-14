/**
 * Event envelopes, delivery leases, receipts and operator history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { DeliveryState } from "@envoyos/protocol/Events"
import { sql } from "drizzle-orm"
import { bigint, index, integer, jsonb, pgSchema, primaryKey, text, uuid } from "drizzle-orm/pg-core"

/**
 * Dedicated namespace for application event history.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const events = pgSchema("events")

const target = () => ({ app: text().notNull(), resource: text().notNull(), resourceId: text("resource_id").notNull() })

/**
 * Resource counters survive history cleanup and serialize concurrent updates.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const revisions = events.table("revisions", {
  ...target(),
  revision: bigint("revision", { mode: "number" }).notNull()
}, (t) => [primaryKey({ columns: [t.app, t.resource, t.resourceId] })])

/**
 * Committed versioned facts. Payloads contain validated references only.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const outbox = events.table(
  "outbox",
  {
    id: uuid().primaryKey().defaultRandom(),
    ...target(),
    name: text().notNull(),
    version: integer().notNull(),
    revision: bigint("revision", { mode: "number" }).notNull(),
    occurred: bigint("occurred", { mode: "number" }).notNull(),
    trace: text().notNull(),
    originatingSpan: text("originating_span").default(
      sql`nullif(current_setting('workspace.originating_span', true), '')`
    ),
    correlation: uuid().notNull(),
    causation: uuid(),
    payload: jsonb().notNull().$type<Record<string, string>>()
  },
  (t) => [
    index("event_resource").on(t.app, t.resource, t.resourceId, t.revision),
    index("event_page").on(t.occurred, t.id)
  ]
)

/**
 * Admission limits and operator overrides for each registered consumer.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const subscribers = events.table("subscribers", {
  id: text().primaryKey(),
  mode: text().$type<"active" | "paused" | "draining">().notNull().default("active"),
  capacity: integer().notNull(),
  retries: integer().notNull()
})

const identity = () => ({
  event: uuid().notNull().references(() => outbox.id, { onDelete: "cascade" }),
  subscriber: text().notNull().references(() => subscribers.id)
})

/**
 * Current delivery generation and its claim or retry deadline in Unix milliseconds.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveries = events.table("deliveries", {
  ...identity(),
  state: text().$type<DeliveryState>().notNull().default("pending"),
  generation: integer().notNull().default(0),
  failures: integer().notNull().default(0),
  due: bigint("due", { mode: "number" }).notNull(),
  error: text()
}, (t) => [primaryKey({ columns: [t.event, t.subscriber] }), index("delivery_due").on(t.subscriber, t.state, t.due)])

/**
 * One entry per lease, including interrupted and rejected attempts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const attempts = events.table("attempts", {
  ...identity(),
  generation: integer().notNull(),
  started: bigint("started", { mode: "number" }).notNull(),
  outcome: text().notNull(),
  error: text()
}, (t) => [primaryKey({ columns: [t.event, t.subscriber, t.generation] })])

/**
 * Durable evidence of a committed effect. Keep through the deduplication window.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const receipts = events.table("receipts", {
  ...identity(),
  completed: bigint("completed", { mode: "number" }).notNull()
}, (t) => [primaryKey({ columns: [t.event, t.subscriber] })])

/**
 * Replay and reconciliation decisions retained independently of the envelope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const audit = events.table("audit", {
  id: uuid().primaryKey().defaultRandom(),
  event: uuid(),
  subscriber: text().notNull(),
  actor: uuid().notNull(),
  reason: text().notNull(),
  action: text().notNull(),
  at: bigint("at", { mode: "number" }).notNull()
})

/**
 * Enabled application IDs observed at the last scheduler startup.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const enabledApps = events.table("enabled_apps", { id: text().primaryKey() })
