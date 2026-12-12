import { pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core"

export const core = pgSchema("core")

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
