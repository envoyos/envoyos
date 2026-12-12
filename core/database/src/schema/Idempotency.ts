/**
 * Replay records scoped to an application, principal and operation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core"

/**
 * PostgreSQL namespace for installation-wide tables.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const core = pgSchema("core")

/**
 * Request digests and result IDs scoped to one principal, application, operation and key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const idempotency = core.table("idempotency", {
  principal: text().notNull(),
  application: text().notNull(),
  operation: text().notNull(),
  keyDigest: text("key_digest").notNull(),
  requestDigest: text("request_digest").notNull(),
  resultId: uuid("result_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
}, (row) => [
  primaryKey({ columns: [row.principal, row.application, row.operation, row.keyDigest] })
])
