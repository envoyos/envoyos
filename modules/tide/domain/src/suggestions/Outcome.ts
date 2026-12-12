/**
 * How a posted suggestion did: its post's metrics 24 and 72 hours after posting, against the account's median for the
 * same kind of post, and for a reply whether the person it answered engaged back.
 *
 * @since 0.0.1
 */
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Schema from "effect/Schema"
import type { XCounts } from "../x/XPost.ts"

/**
 * A post's metrics at one moment.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Metrics = Schema.Struct({
  impressions: Schema.Int,
  engagements: Schema.Int,
  likes: Schema.Int,
  replies: Schema.Int,
  reposts: Schema.Int,
  quotes: Schema.Int,
  bookmarks: Schema.Int,
  profileVisits: Schema.Int,
  follows: Schema.Int
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Metrics = typeof Metrics.Type

/**
 * What a posted suggestion did: the metrics first captured past 24 hours (`h24`) and past 72 hours (`h72`, then
 * `final`), each figure over the account's median for the same kind (`relative`, `null` without enough posts to
 * compare), and for a reply whether the author it answered replied or liked back.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Outcome = Schema.Struct({
  h24: Schema.optionalKey(Metrics),
  h72: Schema.optionalKey(Metrics),
  final: Schema.Boolean,
  relative: Schema.NullOr(Schema.Struct({
    impressions: Schema.NullOr(Schema.Number),
    engagementRate: Schema.NullOr(Schema.Number),
    follows: Schema.NullOr(Schema.Number)
  })),
  replyOutcome: Schema.optionalKey(Schema.Struct({ authorReplied: Schema.Boolean, authorLiked: Schema.Boolean }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome = typeof Outcome.Type

/**
 * When an outcome's stages fill, after the post.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const OUTCOME_AT = { h24: Duration.hours(24), h72: Duration.hours(72) } as const

/**
 * How far back the account's posts a figure is compared with go, and how many it needs.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const RELATIVE_WINDOW = Duration.days(28)

/**
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const RELATIVE_MIN_POSTS = 3

/**
 * Which stage a point captured at `capturedAt` fills for a post made at `postedAt`: none before 24 hours, `h24` before
 * 72, `h72` from then on.
 *
 * **Example** (A day and an hour on)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { stageOf } from "@envoyos/tide-domain/suggestions/Outcome"
 * import * as DateTime from "effect/DateTime"
 *
 * const posted = DateTime.makeUnsafe("2026-12-10T09:00:00Z")
 * assert.strictEqual(stageOf(posted, DateTime.makeUnsafe("2026-12-11T10:00:00Z")), "h24")
 * ```
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const stageOf = (postedAt: DateTime.Utc, capturedAt: DateTime.Utc): "none" | "h24" | "h72" => {
  const age = DateTime.distance(postedAt, capturedAt)
  if (Duration.isLessThan(age, OUTCOME_AT.h24)) return "none"
  return Duration.isLessThan(age, OUTCOME_AT.h72) ? "h24" : "h72"
}

/**
 * Metrics from X's analytics (`Impressions`, `Engagements`, `Likes`, `Replies`, `Retweets`, `Bookmark`,
 * `ProfileVisits`, `Follows`), each the post's own count where the analytics lack it (quotes always: X's analytics
 * don't count them). Without either, a figure is 0; engagements fall back to the counts' sum.
 *
 * **Example** (Analytics without likes)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { metricsOf } from "@envoyos/tide-domain/suggestions/Outcome"
 *
 * const counts = { views: 90, likes: 4, replies: 1, reposts: 0, quotes: 2, bookmarks: 0 }
 * assert.strictEqual(metricsOf({ Impressions: 120 }, counts).likes, 4)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const metricsOf = (analytics: Readonly<Record<string, number>>, counts: XCounts | null): Metrics => {
  const counted = (key: "likes" | "replies" | "reposts" | "quotes" | "bookmarks") => counts?.[key] ?? 0
  const sum = counted("likes") + counted("replies") + counted("reposts") + counted("quotes") + counted("bookmarks")
  return {
    impressions: analytics["Impressions"] ?? counts?.views ?? 0,
    engagements: analytics["Engagements"] ?? sum,
    likes: analytics["Likes"] ?? counted("likes"),
    replies: analytics["Replies"] ?? counted("replies"),
    reposts: analytics["Retweets"] ?? counted("reposts"),
    quotes: counted("quotes"),
    bookmarks: analytics["Bookmark"] ?? counted("bookmarks"),
    profileVisits: analytics["ProfileVisits"] ?? 0,
    follows: analytics["Follows"] ?? 0
  }
}

const median = (values: ReadonlyArray<number>): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/**
 * The median of each metric over `posts`; `null` with fewer than `RELATIVE_MIN_POSTS`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const mediansOf = (posts: ReadonlyArray<Metrics>): Metrics | null => {
  if (posts.length < RELATIVE_MIN_POSTS) return null
  const of = (key: keyof Metrics) => median(posts.map((post) => post[key]))
  return {
    impressions: of("impressions"),
    engagements: of("engagements"),
    likes: of("likes"),
    replies: of("replies"),
    reposts: of("reposts"),
    quotes: of("quotes"),
    bookmarks: of("bookmarks"),
    profileVisits: of("profileVisits"),
    follows: of("follows")
  }
}

const ratio = (value: number | null, base: number | null) =>
  value === null || base === null || base === 0 ? null : Math.round((value / base) * 100) / 100

const rateOf = (metrics: Metrics) => metrics.impressions === 0 ? null : metrics.engagements / metrics.impressions

/**
 * Each figure over its median, to 2 decimals: impressions, engagement rate (engagements over impressions) and follows.
 * A figure whose median is 0 is `null`; no medians, `null`.
 *
 * **Example** (1,800 impressions against a median of 1,000)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { relativeOf } from "@envoyos/tide-domain/suggestions/Outcome"
 *
 * const zero = { impressions: 0, engagements: 0, likes: 0, replies: 0, reposts: 0, quotes: 0, bookmarks: 0, profileVisits: 0, follows: 0 }
 * const relative = relativeOf({ ...zero, impressions: 1800 }, { ...zero, impressions: 1000 })
 * assert.strictEqual(relative?.impressions, 1.8)
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const relativeOf = (metrics: Metrics, medians: Metrics | null): Outcome["relative"] =>
  medians === null ? null : {
    impressions: ratio(metrics.impressions, medians.impressions),
    engagementRate: ratio(rateOf(metrics), rateOf(medians)),
    follows: ratio(metrics.follows, medians.follows)
  }
