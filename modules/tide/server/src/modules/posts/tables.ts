import { XPost } from "@envoyos/tide-domain/x/XPost"
import { sql } from "drizzle-orm"
import { boolean, foreignKey, index, integer, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, parserVersion, tsvector, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Posts a user's captures held, each once per user (another user's copy is their own), as last seen: the whole
 * `XPost`, with the columns queries filter on beside it and its text searchable.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const posts = tideSchema.table("posts", {
  userId: userId(),
  xPostId: text("x_post_id").notNull(),
  authorXUserId: text("author_x_user_id").notNull(),
  post: jsonbSchema(XPost)("post").notNull(),
  text: text("text").notNull(),
  search: tsvector("search").generatedAlwaysAs(sql`to_tsvector('english', text)`),
  createdAt: dateTimeUtc("created_at").notNull(),
  firstSeenAt: dateTimeUtc("first_seen_at").notNull(),
  lastSeenAt: dateTimeUtc("last_seen_at").notNull(),
  /** When a capture showed the post deleted on X: kept, but shown nowhere. */
  deletedAt: dateTimeUtc("deleted_at"),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.xPostId] }),
  index("posts_user_author_created_idx").on(table.userId, table.authorXUserId, table.createdAt),
  index("posts_user_created_idx").on(table.userId, table.createdAt),
  index("posts_search_idx").using("gin", table.search),
  // Threads and the inbox read these out of the post.
  index("posts_user_conversation_idx").on(table.userId, sql`(${table.post}->>'conversationId')`),
  index("posts_user_reply_to_idx").on(table.userId, sql`(${table.post}->'replyTo'->>'userId')`),
  index("posts_mentions_idx").using("gin", sql`(${table.post}->'entities'->'mentions')`)
])

/**
 * A post's counts each time they were seen to change: its history.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const postMetrics = tideSchema.table("post_metrics", {
  userId: userId(),
  xPostId: text("x_post_id").notNull(),
  capturedAt: dateTimeUtc("captured_at").notNull(),
  views: integer("views"),
  likes: integer("likes").notNull(),
  replies: integer("replies").notNull(),
  reposts: integer("reposts").notNull(),
  quotes: integer("quotes").notNull(),
  bookmarks: integer("bookmarks").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.xPostId, table.capturedAt] }),
  index("post_metrics_user_captured_idx").on(table.userId, table.capturedAt),
  foreignKey({ columns: [table.userId, table.xPostId], foreignColumns: [posts.userId, posts.xPostId] }).onDelete(
    "cascade"
  )
])

/**
 * Where a feed served a post to one of the user's accounts: which feed, at which place, whether as an ad, with what
 * line above it. One per post per response; re-parsing a capture adds none. (Whether it stayed on screen, and for how
 * long, comes with the extension's `seen` records.)
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sightings = tideSchema.table("sightings", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  xPostId: text("x_post_id").notNull(),
  surface: text("surface").notNull(),
  position: integer("position").notNull(),
  promoted: boolean("promoted").notNull(),
  socialContext: text("social_context"),
  servedAt: dateTimeUtc("served_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record, table.xPostId] }),
  index("sightings_user_account_served_idx").on(table.userId, table.accountId, table.servedAt),
  index("sightings_user_post_idx").on(table.userId, table.xPostId),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.xPostId], foreignColumns: [posts.userId, posts.xPostId] }).onDelete(
    "cascade"
  )
])

/**
 * What each of the user's accounts had done to a post, as last seen: liked, bookmarked, reposted.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const postStates = tideSchema.table("post_states", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xPostId: text("x_post_id").notNull(),
  liked: boolean("liked").notNull(),
  bookmarked: boolean("bookmarked").notNull(),
  reposted: boolean("reposted").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull(),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xPostId] }),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.xPostId], foreignColumns: [posts.userId, posts.xPostId] }).onDelete(
    "cascade"
  )
])
