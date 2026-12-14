/**
 * Webhook registrations, replay protection and durable attempts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { vault } from "@envoyos/identity/Schema"
import { bigint, boolean, index, integer, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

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
    id: uuid().defaultRandom().primaryKey(),
    owner: uuid().notNull(),
    label: text().notNull(),
    provider: text(),
    connection: uuid().references(() => connections.id),
    connectionRevision: integer("connection_revision"),
    destination: text(),
    app: text(),
    events: text().array().notNull(),
    credential: uuid().notNull().references(() => vault.id),
    version: integer().notNull().default(1),
    enabled: boolean().notNull().default(true),
    since: bigint("since", { mode: "number" }).notNull(),
    rejected: integer().notNull().default(0),
    lastFailure: text("last_failure"),
    lastRejected: bigint("last_rejected", { mode: "number" })
  },
  (t) => [
    index("hook_owner").on(t.owner),
    index("hook_source").on(t.connection),
    index("hook_app").on(t.app, t.enabled)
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
    id: uuid().defaultRandom().primaryKey(),
    endpoint: uuid().notNull().references(() => endpoints.id),
    provider: text().notNull(),
    connection: uuid().notNull().references(() => connections.id),
    delivery: text().notNull(),
    kind: text().notNull(),
    digest: text().notNull(),
    received: bigint("received", { mode: "number" }).notNull()
  },
  (t) => [
    uniqueIndex("hook_receipt").on(t.provider, t.connection, t.delivery),
    index("hook_received").on(t.endpoint, t.received)
  ]
)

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
    id: uuid().defaultRandom().primaryKey(),
    event: uuid().notNull(),
    endpoint: uuid().notNull().references(() => endpoints.id),
    body: text().notNull(),
    state: text().$type<"pending" | "sending" | "accepted" | "retry" | "failed" | "unknown">().notNull().default(
      "pending"
    ),
    generation: integer().notNull().default(0),
    failures: integer().notNull().default(0),
    created: bigint("created", { mode: "number" }).notNull(),
    due: bigint("due", { mode: "number" }).notNull()
  },
  (t) => [
    uniqueIndex("hook_delivery").on(t.endpoint, t.event),
    index("hook_due").on(t.state, t.due),
    index("hook_history").on(t.endpoint, t.created)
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
  delivery: uuid().notNull().references(() => deliveries.id),
  generation: integer().notNull(),
  version: integer().notNull(),
  started: bigint("started", { mode: "number" }).notNull(),
  elapsed: bigint("elapsed", { mode: "number" }),
  status: integer(),
  outcome: text().notNull(),
  reason: text()
}, (t) => [primaryKey({ columns: [t.delivery, t.generation] })])
