import { XAbout, XUser } from "@envoyos/tide-domain/x/XUser"
import { sql } from "drizzle-orm"
import { boolean, foreignKey, index, integer, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, jsonbSchema, parserVersion, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * People a user's captures showed, each once per user, as last seen: the whole `XUser`, and their handle to look up.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const people = tideSchema.table("people", {
  userId: userId(),
  xUserId: text("x_user_id").notNull(),
  handle: text("handle").notNull(),
  profile: jsonbSchema(XUser)("profile").notNull(),
  /** "About this account", when a capture held it. */
  about: jsonbSchema(XAbout)("about"),
  firstSeenAt: dateTimeUtc("first_seen_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull(),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.xUserId] }),
  index("people_user_handle_idx").on(table.userId, sql`lower(${table.handle})`)
])

/**
 * A person's counts and profile each time they were seen to change: their history.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const peopleSnapshots = tideSchema.table("people_snapshots", {
  userId: userId(),
  xUserId: text("x_user_id").notNull(),
  capturedAt: dateTimeUtc("captured_at").notNull(),
  handle: text("handle").notNull(),
  name: text("name").notNull(),
  bio: text("bio"),
  followers: integer("followers").notNull(),
  following: integer("following").notNull(),
  posts: integer("posts").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.xUserId, table.capturedAt] }),
  foreignKey({ columns: [table.userId, table.xUserId], foreignColumns: [people.userId, people.xUserId] })
    .onDelete("cascade")
])

/**
 * How a person stands towards each of the user's accounts, as last seen: followed by it, following it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const relationships = tideSchema.table("relationships", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  following: boolean("following").notNull(),
  followedBy: boolean("followed_by").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull(),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xUserId] }),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.xUserId], foreignColumns: [people.userId, people.xUserId] })
    .onDelete("cascade")
])

/**
 * How a person stood towards one of the user's accounts each time that was seen to differ from the sighting before it
 * in time: the history `relationship_changes` is read from, kept so a late capture lands in its place.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const relationshipHistory = tideSchema.table("relationship_history", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  at: dateTimeUtc("at").notNull(),
  following: boolean("following").notNull(),
  followedBy: boolean("followed_by").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xUserId, table.at] }),
  index("relationship_history_user_person_idx").on(table.userId, table.xUserId),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])

/**
 * How a person's standing towards one of the user's accounts changed, and when it was seen to: the account followed or
 * unfollowed them, they followed or unfollowed it.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const relationshipChanges = tideSchema.table("relationship_changes", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  change: text("change", { enum: ["followed", "unfollowed", "followedBy", "unfollowedBy"] }).notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xUserId, table.at, table.change] }),
  index("relationship_changes_user_account_at_idx").on(table.userId, table.accountId, table.at),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])

/**
 * People X recommended to one of the user's accounts, each time: "Who to follow" and its REST lists.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recommendations = tideSchema.table("recommendations", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  captureId: typeId("capture")("capture_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.accountId, table.xUserId] }),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])

/**
 * How each person and each of the user's accounts answered each other over 30 days, and the post of theirs waiting for
 * an answer: recomputed for the people a parse touched and for everyone nightly (`PeopleStats`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const peopleStats = tideSchema.table("people_stats", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  xUserId: text("x_user_id").notNull(),
  theirReplies30d: integer("their_replies_30d").notNull().default(0),
  yourReplies30d: integer("your_replies_30d").notNull().default(0),
  theirMentions30d: integer("their_mentions_30d").notNull().default(0),
  theirLikes30d: integer("their_likes_30d").notNull().default(0),
  yourQuotes30d: integer("your_quotes_30d").notNull().default(0),
  lastFromThemAt: dateTimeUtc("last_from_them_at"),
  lastFromYouAt: dateTimeUtc("last_from_you_at"),
  waitingSince: dateTimeUtc("waiting_since"),
  /** The post to answer. */
  waitingPostId: text("waiting_post_id"),
  /** The owner's last "Done": posts of theirs before it wait no more. */
  doneAt: dateTimeUtc("done_at"),
  computedAt: dateTimeUtc("computed_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xUserId] }),
  index("people_stats_user_account_waiting_idx").on(table.userId, table.accountId, table.waitingSince).where(
    sql`${table.waitingSince} is not null`
  ),
  index("people_stats_user_person_idx").on(table.userId, table.xUserId),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.xUserId], foreignColumns: [people.userId, people.xUserId] })
    .onDelete("cascade")
])
