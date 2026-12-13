import { telegramLinks } from "@envoyos/notifications/Schema"
import { TelegramAction } from "@envoyos/tide-domain/telegram/Actions"
import { foreignKey, index, primaryKey, text, uuid } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { conversations } from "../ask/tables.ts"
import { userId } from "../users/tables.ts"

/** @internal */
export const telegramThreads = tideSchema.table("telegram_threads", {
  userId: userId().primaryKey(),
  link: uuid().notNull().references(() => telegramLinks.id, { onDelete: "cascade" }),
  conversationId: typeId("conversation")("conversation_id")
}, (table) => [
  foreignKey({
    columns: [table.userId, table.conversationId],
    foreignColumns: [conversations.userId, conversations.id]
  })
])

/**
 * What each button a user was sent does, behind its short random id: owned by the user, expiring, and, for a move,
 * used once.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const telegramActions = tideSchema.table("telegram_actions", {
  userId: userId(),
  id: text("id").notNull(),
  action: jsonbSchema(TelegramAction)("action").notNull(),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  usedAt: dateTimeUtc("used_at"),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("telegram_actions_expires_idx").on(table.expiresAt)
])
