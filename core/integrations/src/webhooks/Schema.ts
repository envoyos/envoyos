/**
 * Webhook registrations, replay protection and durable attempts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { durationMillis, epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { vault } from "@envoyos/identity/Schema"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import { boolean, index, integer, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

import { providers } from "../providers/Contract.ts"
import { connections } from "../Schema.ts"

/**
 * Namespace for inbound and outbound webhook state.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const webhooks = pgSchema("webhooks")

/**
 * Endpoint ownership and signing key reference. Only receivers have a connection.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const endpoints = webhooks.table(
  "endpoints",
  {
    id: generatedId(),
    // No foreign key: the singleton owner row is never deleted.
    owner: uuid().notNull().$type<OwnerId>(),
    label: text().notNull(),
    provider: text({ enum: providers }),
    connection: uuid().references(() => connections.id),
    connectionRevision: integer("connection_revision"),
    destination: text(),
    app: text(),
    events: text().array().notNull(),
    credential: uuid().notNull().references(() => vault.id),
    version: integer().notNull().default(1),
    enabled: boolean().notNull().default(true),
    since: epochMillis().notNull(),
    rejected: integer().notNull().default(0),
    lastFailure: text("last_failure"),
    lastRejected: epochMillis("last_rejected")
  },
  (t) => [
    index("hook_owner").on(t.owner),
    index("hook_source").on(t.connection),
    index("hook_app").on(t.app, t.enabled),
    index("endpoints_credential").on(t.credential),
    oneOf("endpoints_provider", t.provider, providers)
  ]
)

/**
 * Each upstream delivery is unique within its provider and connected account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const receipts = webhooks.table(
  "receipts",
  {
    id: generatedId(),
    endpoint: uuid().notNull().references(() => endpoints.id, { onDelete: "cascade" }),
    provider: text({ enum: providers }).notNull(),
    connection: uuid().notNull().references(() => connections.id),
    delivery: text().notNull(),
    kind: text().notNull(),
    digest: text().notNull(),
    received: epochMillis().notNull()
  },
  (t) => [
    uniqueIndex("hook_receipt").on(t.provider, t.connection, t.delivery),
    index("hook_received").on(t.endpoint, t.received),
    index("receipts_connection").on(t.connection),
    index("receipts_received").on(t.received),
    oneOf("receipts_provider", t.provider, providers)
  ]
)

/**
 * Outgoing delivery states that stay until the owner retries or confirms. Retention prunes these deliveries.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const finishedDeliveryStates = ["accepted", "failed", "unknown"] as const

/**
 * Every state of an outgoing delivery.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveryStates = ["pending", "sending", "retry", ...finishedDeliveryStates] as const

/**
 * How one outgoing attempt ended. An attempt starts as `sending`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const attemptOutcomes = ["sending", "accepted", "retry", "failed", "unknown"] as const

/**
 * Retry policy, immutable signed body and delivery identity independent of outbox retention.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveries = webhooks.table(
  "deliveries",
  {
    id: generatedId(),
    // No foreign key: a delivery keeps its identity after retention prunes the outbox event.
    event: uuid().notNull(),
    endpoint: uuid().notNull().references(() => endpoints.id, { onDelete: "cascade" }),
    body: text().notNull(),
    state: text({ enum: deliveryStates }).notNull().default("pending"),
    generation: integer().notNull().default(0),
    failures: integer().notNull().default(0),
    created: epochMillis().notNull(),
    due: epochMillis().notNull()
  },
  (t) => [
    uniqueIndex("hook_delivery").on(t.endpoint, t.event),
    index("hook_due").on(t.state, t.due),
    index("hook_history").on(t.endpoint, t.created),
    index("deliveries_finished").on(t.created).where(
      sql`${t.state} IN (${sql.raw(finishedDeliveryStates.map((state) => `'${state}'`).join(", "))})`
    ),
    oneOf("deliveries_state", t.state, deliveryStates)
  ]
)

/**
 * Sanitized results exclude signatures, payloads, response bytes and destination credentials.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const attempts = webhooks.table("attempts", {
  delivery: uuid().notNull().references(() => deliveries.id, { onDelete: "cascade" }),
  generation: integer().notNull(),
  version: integer().notNull(),
  started: epochMillis().notNull(),
  elapsed: durationMillis(),
  status: integer(),
  outcome: text({ enum: attemptOutcomes }).notNull(),
  reason: text()
}, (t) => [primaryKey({ columns: [t.delivery, t.generation] }), oneOf("attempts_outcome", t.outcome, attemptOutcomes)])
