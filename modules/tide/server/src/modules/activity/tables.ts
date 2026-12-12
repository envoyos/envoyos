import { boolean, foreignKey, index, integer, primaryKey, real, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

// Every table here is about one of the user's accounts, read from one capture's records: keyed by the capture and
// the record, so parsing a capture again writes nothing twice.
const ofAccount = { userId: userId(), accountId: typeId("account")("account_id").notNull() }
const owned = <T extends { userId: any; accountId: any }>(table: T) =>
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")

/**
 * What the user did on X with an account: posted, replied, liked, followed, …, from X's own requests.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const actions = tideSchema.table("actions", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  kind: text("kind").notNull(),
  xPostId: text("x_post_id"),
  xUserId: text("x_user_id"),
  /** What was written: a post's, a reply's or a quote's text. */
  text: text("text"),
  /** The post an action made (a post, a reply, a quote). */
  madePostId: text("made_post_id"),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record] }),
  index("actions_user_account_at_idx").on(table.userId, table.accountId, table.at),
  owned(table)
])

/**
 * Clicks in X's interface that aren't actions on X: posts and profiles opened, links out, replies started, menus.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const clicks = tideSchema.table("clicks", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  kind: text("kind").notNull(),
  xPostId: text("x_post_id"),
  handle: text("handle"),
  href: text("href"),
  label: text("label"),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record] }),
  index("clicks_user_account_at_idx").on(table.userId, table.accountId, table.at),
  owned(table)
])

/**
 * Posts that stayed on screen, and for how long: what was read, as opposed to what a feed served. A record can show
 * a post more than once (its page, then the feed again): each time is a view.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const views = tideSchema.table("views", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  xPostId: text("x_post_id").notNull(),
  dwellMs: integer("dwell_ms").notNull(),
  pageUrl: text("page_url"),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record, table.xPostId, table.at] }),
  index("views_user_account_at_idx").on(table.userId, table.accountId, table.at),
  index("views_user_post_idx").on(table.userId, table.xPostId),
  owned(table)
])

/**
 * How much of each video played, per capture: starts, the furthest point, its length, whether it ended.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const videoWatches = tideSchema.table("video_watches", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  xPostId: text("x_post_id").notNull(),
  plays: integer("plays").notNull(),
  furthestS: real("furthest_s").notNull(),
  durationS: real("duration_s"),
  ended: boolean("ended").notNull(),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.accountId, table.xPostId] }),
  owned(table)
])

/**
 * Searches made on X: the words, and whether for the top or the latest posts.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const searches = tideSchema.table("searches", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  record: integer("record").notNull(),
  query: text("query").notNull(),
  product: text("product"),
  at: dateTimeUtc("at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.record] }),
  index("searches_user_account_at_idx").on(table.userId, table.accountId, table.at),
  owned(table)
])

/**
 * Browsing in sessions, as each capture saw them (ten minutes idle ends one): pages opened, posts read and engaged
 * with. A session that runs across captures is in each; the read models join sessions that touch.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const browsingSessions = tideSchema.table("browsing_sessions", {
  ...ofAccount,
  captureId: typeId("capture")("capture_id").notNull(),
  startedAt: dateTimeUtc("started_at").notNull(),
  endedAt: dateTimeUtc("ended_at").notNull(),
  pages: integer("pages").notNull(),
  read: integer("read").notNull(),
  engaged: integer("engaged").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.captureId, table.accountId, table.startedAt] }),
  index("browsing_sessions_user_account_started_idx").on(table.userId, table.accountId, table.startedAt),
  owned(table)
])
