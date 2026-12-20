/**
 * Replay records scoped to an application, principal and operation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { index, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { epochMillis } from "../Columns.ts"
import { core } from "./Core.ts"

/**
 * How long a key replays its first result, in milliseconds. After this a key claims afresh.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const idempotencyTtl = 7 * 86_400_000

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
  createdAt: epochMillis("created_at").notNull()
}, (row) => [
  primaryKey({ columns: [row.principal, row.application, row.operation, row.keyDigest] }),
  index("idempotency_created").on(row.createdAt)
])
