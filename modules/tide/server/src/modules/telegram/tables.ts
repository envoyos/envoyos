import { TelegramAction } from "@envoyos/tide-domain/telegram/Actions"
import { foreignKey, index, primaryKey, text, unique } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { conversations } from "../ask/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * The Telegram chat each user's messages go to: one chat a user, and a chat links to one user. It carries the Ask
 * conversation the chat is in, until `/ask` starts another (a paired foreign key can't null one column, so deleting the
 * conversation clears it first: `Conversations.delete`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const telegramLinks = tideSchema.table("telegram_links", {
  userId: userId().primaryKey(),
  chatId: text("chat_id").notNull(),
  // The Telegram account that linked it: only its clicks and commands count.
  telegramUserId: text("telegram_user_id").notNull(),
  name: text("name"),
  linkedAt: dateTimeUtc("linked_at").notNull(),
  conversationId: typeId("conversation")("conversation_id")
}, (table) => [
  unique("telegram_links_chat_unique").on(table.chatId),
  foreignKey({
    columns: [table.userId, table.conversationId],
    foreignColumns: [conversations.userId, conversations.id]
  })
])

/**
 * One-time codes that link a chat (by their hash), each valid for 15 minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const telegramLinkCodes = tideSchema.table("telegram_link_codes", {
  codeHash: text("code_hash").primaryKey(),
  userId: userId(),
  expiresAt: dateTimeUtc("expires_at").notNull()
}, (table) => [index("telegram_link_codes_user_idx").on(table.userId)])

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
