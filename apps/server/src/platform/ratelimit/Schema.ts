/**
 * Installation-wide sensitive operation limits.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { core } from "@envoyos/database/schema/Idempotency"
import { bigint, integer, text } from "drizzle-orm/pg-core"

/**
 * One counter and window deadline per sensitive operation bucket.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const limits = core.table("security_limits", {
  bucket: text().primaryKey(),
  until: bigint({ mode: "number" }).notNull(),
  used: integer().notNull()
})
