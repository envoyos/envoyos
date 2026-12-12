import { NotificationKind } from "@envoyos/tide-domain/notifications/Notification"
import { foreignKey, index, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Every message sent on Telegram, by its key (`brief:<day>`, `learned:<cycleId>`, `reminder:<id>`): a key is sent once.
 * A row is claimed before the message goes, and dropped if it doesn't.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const notificationLog = tideSchema.table("notification_log", {
  userId: userId(),
  key: text("key").notNull(),
  kind: text("kind", { enum: NotificationKind.literals }).notNull(),
  accountId: typeId("account")("account_id"),
  // The user's day when it was sent: what the daily caps count.
  day: text("day").notNull(),
  chatId: text("chat_id").notNull(),
  messageId: text("message_id"),
  sentAt: dateTimeUtc("sent_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.key] }),
  index("notification_log_user_day_idx").on(table.userId, table.day),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])
