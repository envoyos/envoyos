import { integer, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc } from "../db/columns.ts"
import { tideSchema } from "../db/TideSchema.ts"

/**
 * Idempotent writes' replies, by caller (a session's or a device token's hash, or an address) and key, kept a day
 * (`Idempotency.ts`). `status` is null while the first request runs.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const idempotencyKeys = tideSchema.table("idempotency_keys", {
  caller: text("caller").notNull(),
  key: text("key").notNull(),
  hash: text("hash").notNull(),
  status: integer("status"),
  contentType: text("content_type"),
  /** The reply's bytes, base64. */
  body: text("body"),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [primaryKey({ columns: [table.caller, table.key] })])
