import { foreignKey, index, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, parserVersion, reportedAt, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * X's notifications to one of the user's accounts, as X listed them: what, words, link, when, who and which posts.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const xNotifications = tideSchema.table("x_notifications", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xNotificationId: text("x_notification_id").notNull(),
  kind: text("kind").notNull(),
  icon: text("icon").notNull(),
  message: text("message").notNull(),
  url: text("url"),
  at: dateTimeUtc("at").notNull(),
  actorIds: text("actor_ids").array().notNull(),
  postIds: text("post_ids").array().notNull(),
  /** When a capture last showed it: a later one's wording and people replace an earlier one's. */
  seenAt: reportedAt("seen_at"),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xNotificationId] }),
  index("x_notifications_user_account_at_idx").on(table.userId, table.accountId, table.at),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])

/**
 * People who engaged with one of the user's accounts: liked, reposted or followed it (from notifications), or replied
 * to, quoted or mentioned it (from their posts). Once per person, kind and post, at the first time seen.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const interactions = tideSchema.table("interactions", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  kind: text("kind").notNull(),
  /** The post engaged with, or `""` for a follow. */
  xPostId: text("x_post_id").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xUserId, table.kind, table.xPostId] }),
  index("interactions_user_account_at_idx").on(table.userId, table.accountId, table.at),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])
