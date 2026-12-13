/**
 * An account's health, day by day: its reach, engagement, followers and rhythm, and the flags raised when one of them
 * moves sharply. Flags inform; they never stop anything.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AccountId } from "../Ids.ts"

/**
 * What a flag says moved.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FlagCode = Schema.Literals([
  "reachDrop",
  "noPosts",
  "postingBurst",
  "unfollowSpike",
  "replyRatioLow",
  "captureStale"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type FlagCode = typeof FlagCode.Type

/**
 * A flag: its code, the value that raised it and the threshold it crossed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HealthFlag = Schema.Struct({ code: FlagCode, value: Schema.Number, threshold: Schema.Number })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type HealthFlag = typeof HealthFlag.Type

/**
 * One day's numbers for an account (`day` is `YYYY-MM-DD` on the owner's clock), its flags, and the model's
 * explanation of them once written.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class HealthDay extends Schema.Class<HealthDay>("@envoyos/tide-domain/health/Health/HealthDay")({
  accountId: AccountId,
  day: Schema.String,
  reachMedian7d: Schema.NullOr(Schema.Number),
  reachMedian28d: Schema.NullOr(Schema.Number),
  engagementRate7d: Schema.NullOr(Schema.Number),
  followersDelta7d: Schema.NullOr(Schema.Int),
  posts7d: Schema.Int,
  replies7d: Schema.Int,
  unfollows7d: Schema.Int,
  unfollowsWeeklyAvg28d: Schema.Number,
  postsLast3d: Schema.Int,
  postsToday: Schema.Int,
  lastCaptureAt: Schema.NullOr(Schema.DateTimeUtc),
  flags: Schema.Array(HealthFlag),
  explanation: Schema.NullOr(Schema.String)
}) {}

/**
 * An account's open flags for Home's banner: the latest day's, with the explanation once written.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class HealthToday extends Schema.Class<HealthToday>("@envoyos/tide-domain/health/Health/HealthToday")({
  accountId: AccountId,
  day: Schema.String,
  flags: Schema.Array(HealthFlag),
  explanation: Schema.NullOr(Schema.String)
}) {}

const percent = (share: number) => `${Math.round(share * 100)}%`

/**
 * A flag in one sentence, for Home's banner and Telegram.
 *
 * **Example** (Reach under its usual)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { flagLine } from "@envoyos/tide-domain/health/Health"
 *
 * const line = flagLine("sample123", { code: "reachDrop", value: 0.42, threshold: 0.6 })
 * assert.strictEqual(line, "Reach on @sample123 is 42% of its usual, under 60%.")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const flagLine = (handle: string, flag: HealthFlag): string => {
  switch (flag.code) {
    case "reachDrop":
      return `Reach on @${handle} is ${percent(flag.value)} of its usual, under ${percent(flag.threshold)}.`
    case "noPosts":
      return `@${handle} hasn't posted in ${flag.threshold} days.`
    case "postingBurst":
      return `@${handle} posted ${flag.value} times today, more than three times its cadence.`
    case "unfollowSpike":
      return `@${handle} lost ${flag.value} followers this week, more than three times the usual.`
    case "replyRatioLow":
      return `@${handle} replied less than once a post this week.`
    case "captureStale":
      return `tide hasn't seen @${handle} in ${flag.value} days, so its numbers may be old.`
  }
}
