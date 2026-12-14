/**
 * Installation-wide sensitive operation limits.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import { integer, text } from "drizzle-orm/pg-core"

/**
 * One counter and window deadline per sensitive operation bucket.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const limits = core.table("security_limits", {
  bucket: text().primaryKey(),
  until: epochMillis().notNull(),
  used: integer().notNull()
})
