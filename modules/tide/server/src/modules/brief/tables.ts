import { primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * The morning brief's text, one per user and day (`YYYY-MM-DD` in the user's time zone): written once, before the
 * digest, so Home and Telegram say the same thing and the model is paid once.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const morningBriefs = tideSchema.table("morning_briefs", {
  userId: userId(),
  day: text("day").notNull(),
  text: text("text").notNull(),
  model: text("model").notNull(),
  generatedAt: dateTimeUtc("generated_at").notNull()
}, (table) => [primaryKey({ columns: [table.userId, table.day] })])
