import { HealthFlag } from "@envoyos/tide-domain/health/Health"
import { foreignKey, integer, primaryKey, real, text } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Each account's health, one row a day (`YYYY-MM-DD` on the owner's clock), with its flags and their explanation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accountHealthDaily = tideSchema.table("account_health_daily", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  day: text("day").notNull(),
  reachMedian7d: real("reach_median_7d"),
  reachMedian28d: real("reach_median_28d"),
  engagementRate7d: real("engagement_rate_7d"),
  followersDelta7d: integer("followers_delta_7d"),
  posts7d: integer("posts_7d").notNull(),
  replies7d: integer("replies_7d").notNull(),
  unfollows7d: integer("unfollows_7d").notNull(),
  unfollowsWeeklyAvg28d: real("unfollows_weekly_avg_28d").notNull(),
  postsLast3d: integer("posts_last_3d").notNull(),
  postsToday: integer("posts_today").notNull(),
  lastCaptureAt: dateTimeUtc("last_capture_at"),
  flags: jsonbSchema(Schema.Array(HealthFlag))("flags").notNull(),
  explanation: text("explanation"),
  computedAt: dateTimeUtc("computed_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.day] }),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade")
])
