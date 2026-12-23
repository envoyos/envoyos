/**
 * Event envelopes, delivery leases, receipts and operator history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import type { Rule } from "@envoyos/protocol/Automation"
import { Control, DeliveryState } from "@envoyos/protocol/Events"
import type { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core"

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
    id: generatedId(),
    ...target(),
    name: text().notNull(),
    version: integer().notNull(),
    revision: bigint("revision", { mode: "number" }).notNull(),
    occurred: epochMillis().notNull(),
    trace: text().notNull(),
    originatingSpan: text("originating_span").default(
      sql`nullif(current_setting('workspace.originating_span', true), '')`
    ),
    // No foreign key: retention prunes each envelope on its own, so a correlation or cause may already be gone.
    correlation: uuid().notNull(),
    causation: uuid(),
    payload: jsonb().notNull().$type<Record<string, string>>()
  },
  (t) => [
    index("event_resource").on(t.app, t.resource, t.resourceId, t.revision),
    index("event_page").on(t.occurred, t.id),
    // Catch-up, tool flows and event history read one topic of one app in order.
    index("event_topic").on(t.app, t.name, t.version, t.occurred, t.id)
  ]
)

/**
 * The subscribers of each event name that database triggers publish, seeded from `lifecycle`. `events.publish` adds
 * `search` when no subscribers are passed, and `events.integration_subscribers` adds `inbox` and, for an enabled
 * endpoint, `webhooks`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const routes = events.table("routes", {
  name: text().primaryKey(),
  resource: text().notNull(),
  search: boolean().notNull(),
  webhooks: boolean().notNull(),
  inbox: boolean().notNull()
})

/**
 * Admission limits and operator overrides for each registered consumer.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const subscribers = events.table("subscribers", {
  id: text().primaryKey(),
  mode: text({ enum: Control.fields.mode.literals }).notNull().default("active"),
  capacity: integer().notNull(),
  retries: integer().notNull()
}, (t) => [oneOf("subscribers_mode", t.mode, Control.fields.mode.literals)])

const identity = () => ({
  event: uuid().notNull().references(() => outbox.id, { onDelete: "cascade" }),
  // Unindexed: the subscribers are a fixed seed list that is never deleted.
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
  state: text({ enum: DeliveryState.literals }).notNull().default("pending"),
  generation: integer().notNull().default(0),
  failures: integer().notNull().default(0),
  due: epochMillis().notNull(),
  error: text()
}, (t) => [
  primaryKey({ columns: [t.event, t.subscriber] }),
  index("delivery_due").on(t.subscriber, t.state, t.due),
  oneOf("deliveries_state", t.state, DeliveryState.literals)
])

/**
 * How one delivery lease ended. A claim starts as `claimed` and takes its delivery's final state, or `expired` when a
 * later claim replaces it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const attemptOutcomes = [
  "claimed",
  "expired",
  "completed",
  "unknown",
  "retry",
  "quarantined",
  "failed"
] as const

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
  started: epochMillis().notNull(),
  outcome: text({ enum: attemptOutcomes }).notNull(),
  error: text()
}, (t) => [
  primaryKey({ columns: [t.event, t.subscriber, t.generation] }),
  oneOf("attempts_outcome", t.outcome, attemptOutcomes)
])

/**
 * Durable evidence of a committed effect. Keep through the deduplication window.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const receipts = events.table("receipts", {
  ...identity(),
  completed: epochMillis().notNull()
}, (t) => [primaryKey({ columns: [t.event, t.subscriber] })])

/**
 * Replay and reconciliation decisions retained independently of the envelope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const audit = events.table("audit", {
  id: generatedId(),
  // No foreign key: a decision keeps naming its event after retention prunes the envelope.
  event: uuid(),
  subscriber: text().notNull(),
  // No foreign key: the actor is the owner, whose singleton row is never deleted.
  actor: uuid().notNull().$type<OwnerId>(),
  reason: text().notNull(),
  action: text().notNull(),
  at: epochMillis().notNull()
}, (t) => [index("audit_at").on(t.at)])

/**
 * Enabled application IDs observed at the last scheduler startup.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const enabledApps = events.table("enabled_apps", { id: text().primaryKey() })

/**
 * Events an app published, keyed by the app's idempotency key. A retry with the same key and content returns its
 * event. `owner` is the owner the app published for, so a delivery to a subscribing app runs as that owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const publications = events.table("publications", {
  // No foreign key: a publication cascades away with its event, so it never outlives the retention window. Text, like
  // `outbox.app`, which names the same installation.
  app: text().notNull().$type<InstallationId>(),
  key: uuid().notNull(),
  digest: text().notNull(),
  event: uuid().notNull().references(() => outbox.id, { onDelete: "cascade" }),
  fields: jsonb().$type<Readonly<Record<string, string>>>().notNull(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  // The call chain the event carries from the run that published it, oldest first. Empty for a root run.
  chain: uuid().$type<InstallationId>().array().notNull().default(sql`'{}'::uuid[]`)
}, (t) => [primaryKey({ columns: [t.app, t.key] }), index("publication_event").on(t.event)])

/**
 * The publisher, release digest and sorted grants a rule pins for one app it names, keyed by the app's manifest id.
 * A reinstall of the same release with the same grants keeps the pin. Another release, publisher or grant set breaks
 * it until the owner reviews the rule again.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface RulePin {
  readonly publisher: string
  readonly digest: string
  readonly grants: ReadonlyArray<string>
}

/**
 * The owner's automation rules, each matching one topic and contract version of a source app.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const rules = events.table("rules", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  // The source app's manifest id. No foreign key: a rule outlives its source installation, stops matching once the app
  // is gone and matches it again when the same publisher's app returns.
  source: text().notNull(),
  topic: text().notNull(),
  version: integer().notNull(),
  revision: integer().notNull(),
  paused: boolean().notNull().default(false),
  definition: jsonb().$type<typeof Rule.Type>().notNull(),
  pins: jsonb().$type<Readonly<Record<string, RulePin>>>().notNull(),
  created: epochMillis().notNull()
}, (t) => [index("rule_trigger").on(t.source, t.topic, t.version)])

/**
 * Every state an automation run can take. `queued`, `waiting`, `running` and `approval` are unfinished. Recovery holds
 * a run as `unknown` until the owner reviews it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const automationStates = [
  "queued",
  "waiting",
  "running",
  "approval",
  "completed",
  "failed",
  "rejected",
  "denied",
  "superseded",
  "expired",
  "filtered",
  "limited",
  "unknown"
] as const

/**
 * Automation states that hold work or wait for the owner. Retention never removes a run in one of them, or its event.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const openAutomationStates = ["queued", "waiting", "running", "approval", "unknown"] as const

/**
 * Automation runs, one per rule and event, with their state, step history and cost.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const automations = events.table("automations", {
  id: generatedId(),
  rule: uuid().notNull().references(() => rules.id),
  event: uuid().notNull().references(() => outbox.id, { onDelete: "cascade" }),
  revision: integer().notNull(),
  state: text({ enum: automationStates }).notNull().default("queued"),
  step: integer().notNull().default(0),
  generation: integer().notNull().default(0),
  created: epochMillis().notNull(),
  due: epochMillis().notNull(),
  started: epochMillis(),
  // Set by an approval, cleared once the next step starts: the approved rest of the rule must start before it.
  approvedUntil: epochMillis("approved_until"),
  // Passes on the current step that made no progress, which space out the next pass, and the consecutive transient
  // failures among them, which fail the run once there are too many.
  attempts: integer().notNull().default(0),
  failures: integer().notNull().default(0),
  history: jsonb().$type<ReadonlyArray<{ step: number; at: number; outcome: string; reference?: string }>>().notNull()
    .default([]),
  values: jsonb().$type<Record<string, string>>().notNull().default({}),
  cost: integer().notNull().default(0)
}, (t) => [
  uniqueIndex("automation_once").on(t.rule, t.event),
  index("automation_due").on(t.state, t.due),
  // Retention checks and cascades look up automations by event.
  index("automation_event").on(t.event),
  oneOf("automations_state", t.state, automationStates)
])
