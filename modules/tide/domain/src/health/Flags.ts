/**
 * When an account's numbers raise a flag. Every threshold is a constant here.
 *
 * @since 0.0.1
 */
import type { Cadence } from "../cadence/Cadence.ts"
import type { FlagCode, HealthDay, HealthFlag } from "./Health.ts"

/**
 * `reachDrop`: the 7-day median reach under this share of the 28-day one.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REACH_DROP_RATIO = 0.6

/**
 * `reachDrop` needs at least this many posts in 7 days.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REACH_DROP_MIN_POSTS = 5

/**
 * `noPosts`: no original post in this many days, while the cadence asks for one a day or more.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const NO_POSTS_DAYS = 3

/**
 * `postingBurst`: more than this many times the cadence's posts in a day.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const POSTING_BURST_FACTOR = 3

/**
 * `unfollowSpike`: unfollows over 7 days above this many times their 28-day weekly average.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const UNFOLLOW_SPIKE_FACTOR = 3

/**
 * `replyRatioLow`: fewer replies than this per post over 7 days, while the cadence asks for replies.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const REPLY_RATIO_MIN = 1

/**
 * `captureStale`: no capture of the account in this many days, so its numbers can't be trusted.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const CAPTURE_STALE_DAYS = 3

const DAY = 86_400_000

/**
 * The flags a day's numbers raise. `noPosts`, `postingBurst` and `replyRatioLow` need a cadence; `captureStale`
 * stands alone (the other numbers can't be trusted).
 *
 * **Example** (A capture four days old)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { flagsOf } from "@envoyos/tide-domain/health/Flags"
 *
 * const numbers = {
 *   reachMedian7d: 100, reachMedian28d: 1000, engagementRate7d: null, followersDelta7d: null, posts7d: 9,
 *   replies7d: 0, unfollows7d: 0, unfollowsWeeklyAvg28d: 0, postsLast3d: 0, postsToday: 0, lastCaptureAt: 0
 * }
 * const flags = flagsOf(numbers, null, 4 * 86_400_000)
 * assert.deepStrictEqual(flags.map((flag) => flag.code), ["captureStale"])
 * ```
 *
 * @stability unstable
 * @category rules
 * @since 0.0.1
 */
export const flagsOf = (
  numbers: Omit<HealthDay, "accountId" | "day" | "flags" | "explanation" | "lastCaptureAt"> & {
    readonly lastCaptureAt: number | null
  },
  cadence: Cadence | null,
  now: number
): ReadonlyArray<HealthFlag> => {
  const staleDays = numbers.lastCaptureAt === null ? Infinity : (now - numbers.lastCaptureAt) / DAY
  if (staleDays >= CAPTURE_STALE_DAYS) {
    return [{ code: "captureStale", value: Math.floor(Math.min(staleDays, 999)), threshold: CAPTURE_STALE_DAYS }]
  }

  const flags: Array<HealthFlag> = []
  const { reachMedian7d: week, reachMedian28d: month } = numbers
  if (numbers.posts7d >= REACH_DROP_MIN_POSTS && week !== null && month !== null && month > 0) {
    const ratio = week / month
    if (ratio < REACH_DROP_RATIO) flags.push({ code: "reachDrop", value: ratio, threshold: REACH_DROP_RATIO })
  }
  if (cadence !== null && cadence.posts >= 1 && numbers.postsLast3d === 0) {
    flags.push({ code: "noPosts", value: NO_POSTS_DAYS, threshold: NO_POSTS_DAYS })
  }
  if (cadence !== null && cadence.posts >= 1 && numbers.postsToday > POSTING_BURST_FACTOR * cadence.posts) {
    flags.push({ code: "postingBurst", value: numbers.postsToday, threshold: POSTING_BURST_FACTOR * cadence.posts })
  }
  const usual = numbers.unfollowsWeeklyAvg28d
  if (usual > 0 && numbers.unfollows7d > UNFOLLOW_SPIKE_FACTOR * usual) {
    flags.push({ code: "unfollowSpike", value: numbers.unfollows7d, threshold: UNFOLLOW_SPIKE_FACTOR * usual })
  }
  if (cadence !== null && cadence.replies >= 1 && numbers.posts7d > 0) {
    const ratio = numbers.replies7d / numbers.posts7d
    if (ratio < REPLY_RATIO_MIN) flags.push({ code: "replyRatioLow", value: ratio, threshold: REPLY_RATIO_MIN })
  }
  return flags
}

/**
 * The flags raised today that weren't yesterday.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const newFlags = (
  today: ReadonlyArray<HealthFlag>,
  yesterday: ReadonlyArray<HealthFlag>
): ReadonlyArray<FlagCode> =>
  today.filter((flag) => !yesterday.some((before) => before.code === flag.code)).map((flag) => flag.code)
