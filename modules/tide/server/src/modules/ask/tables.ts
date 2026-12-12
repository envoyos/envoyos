import { AskSurface, MessagePart, Subject } from "@envoyos/tide-domain/ask/Conversation"
import { TokenUsage } from "@envoyos/tide-domain/models/Prices"
import { boolean, foreignKey, index, primaryKey, text } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Conversations with Ask tide: where each happens, the account it is for and what it is about. A paired foreign key
 * can't null one column, so deleting an account deletes its conversations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const conversations = tideSchema.table("conversations", {
  userId: userId(),
  id: typeId("conversation")("id").notNull(),
  surface: text("surface", { enum: AskSurface.literals }).notNull(),
  accountId: typeId("account")("account_id"),
  subject: jsonbSchema(Schema.NullOr(Subject))("subject"),
  intent: text("intent", { enum: ["repurpose"] }),
  title: text("title"),
  createdAt: dateTimeUtc("created_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("conversations_user_updated_idx").on(table.userId, table.updatedAt),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])

/**
 * Each conversation's messages: the owner's, and each model round of Ask's as it ended (`interrupted` when cut off),
 * with its model and usage. `untrusted` marks a message carrying text from X.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const conversationMessages = tideSchema.table("conversation_messages", {
  userId: userId(),
  conversationId: typeId("conversation")("conversation_id").notNull(),
  id: typeId("message")("id").notNull(),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  parts: jsonbSchema(Schema.Array(MessagePart))("parts").notNull(),
  model: text("model"),
  usage: jsonbSchema(Schema.NullOr(TokenUsage))("usage"),
  untrusted: boolean("untrusted").notNull().default(false),
  interrupted: boolean("interrupted").notNull().default(false),
  createdAt: dateTimeUtc("created_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.conversationId, table.id] }),
  index("conversation_messages_user_conversation_created_idx").on(
    table.userId,
    table.conversationId,
    table.createdAt
  ),
  foreignKey({
    columns: [table.userId, table.conversationId],
    foreignColumns: [conversations.userId, conversations.id]
  }).onDelete("cascade")
])
