import { boolean, foreignKey, index, integer, primaryKey, text } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, parserVersion, reportedAt, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

// X's analytics of one of the user's accounts, from captures signed in as it (so it's verified).
const ofAccount = { userId: userId(), accountId: typeId("account")("account_id").notNull() }

// A series' count as X last reported it: a capture's report replaces another's only when it is as new or newer, so the
// order captures are parsed in doesn't matter.
const reported = () => ({ reportedAt: reportedAt("reported_at"), parserVersion: parserVersion() })
const owned = <T extends { userId: any; accountId: any }>(table: T) =>
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")

/**
 * Each of the account's posts' metrics whenever they changed: `Impressions`, `Likes`, `ProfileVisits`, …
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const postAnalytics = tideSchema.table("post_analytics", {
  ...ofAccount,
  xPostId: text("x_post_id").notNull(),
  capturedAt: dateTimeUtc("captured_at").notNull(),
  impressions: integer("impressions").notNull(),
  metrics: jsonbSchema(Schema.Record(Schema.String, Schema.Number))("metrics").notNull(),
  parserVersion: parserVersion()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.xPostId, table.capturedAt] }),
  index("post_analytics_user_post_idx").on(table.userId, table.xPostId),
  owned(table)
])

/**
 * The account's daily engagement by type, by verified and unverified engagers, as last reported.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accountDaily = tideSchema.table(
  "account_daily",
  {
    ...ofAccount,
    day: dateTimeUtc("day").notNull(),
    metric: text("metric").notNull(),
    verified: boolean("verified").notNull(),
    count: integer("count").notNull(),
    ...reported()
  },
  (
    table
  ) => [primaryKey({ columns: [table.userId, table.accountId, table.day, table.metric, table.verified] }), owned(table)]
)

/**
 * The account's audience's activity by hour (UTC), as last reported: the posting-time heatmap's data.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const audienceHourly = tideSchema.table("audience_hourly", {
  ...ofAccount,
  hour: dateTimeUtc("hour").notNull(),
  metric: text("metric").notNull(),
  count: integer("count").notNull(),
  ...reported()
}, (table) => [primaryKey({ columns: [table.userId, table.accountId, table.hour, table.metric] }), owned(table)])

/**
 * The account's daily engagement by part of its audience: country, age, gender, app, follower or not.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const audienceBreakdown = tideSchema.table("audience_breakdown", {
  ...ofAccount,
  day: dateTimeUtc("day").notNull(),
  dimension: text("dimension").notNull(),
  value: text("value").notNull(),
  metric: text("metric").notNull(),
  count: integer("count").notNull(),
  ...reported()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.day, table.dimension, table.value, table.metric] }),
  owned(table)
])

/**
 * The account's videos' daily playback: quartiles, starts, views and watch time, as last reported.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const videoDaily = tideSchema.table("video_daily", {
  ...ofAccount,
  day: dateTimeUtc("day").notNull(),
  metric: text("metric").notNull(),
  count: integer("count").notNull(),
  ...reported()
}, (table) => [primaryKey({ columns: [table.userId, table.accountId, table.day, table.metric] }), owned(table)])
