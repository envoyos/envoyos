import { foreignKey, index, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { suggestions } from "../suggestions/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Reminders to post scheduled suggestions, sent by Telegram (phase 12) when due and outside quiet hours.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reminders = tideSchema.table("reminders", {
  userId: userId(),
  id: typeId("reminder")("id").notNull(),
  suggestionId: typeId("suggestion")("suggestion_id").notNull(),
  accountId: typeId("account")("account_id").notNull(),
  at: dateTimeUtc("at").notNull(),
  status: text("status", { enum: ["pending", "sent", "cancelled"] }).notNull(),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("reminders_user_suggestion_idx").on(table.userId, table.suggestionId),
  // The sender reads pending reminders by time, across users.
  index("reminders_status_at_idx").on(table.status, table.at),
  foreignKey({ columns: [table.userId, table.suggestionId], foreignColumns: [suggestions.userId, suggestions.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])
