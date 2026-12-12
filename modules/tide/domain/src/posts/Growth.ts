/**
 * How fast a post was growing between two sightings: what tide can say about a post taking off without X's analytics.
 *
 * @since 0.0.1
 */

/**
 * A post's counts at one sighting, at `at` (epoch milliseconds).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface MetricPoint {
  readonly at: number
  readonly views: number | null
  readonly likes: number
  readonly replies: number
  readonly reposts: number
  readonly quotes: number
  readonly bookmarks: number
}

/**
 * Sightings closer than this say nothing about a rate.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const MIN_GROWTH_MINUTES = 15

const HOUR = 3_600_000

/**
 * Growth per hour from `first` to `last`: views (when X showed them both times) and engagements (likes, replies,
 * reposts, quotes and bookmarks together); `undefined` when the sightings are less than 15 minutes apart.
 *
 * **Example** (300 views and 6 engagements in two hours)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { growthOf } from "@envoyos/tide-domain/posts/Growth"
 *
 * const first = { at: 0, views: 100, likes: 1, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 }
 * const last = { at: 7_200_000, views: 400, likes: 5, replies: 1, reposts: 1, quotes: 0, bookmarks: 0 }
 * assert.deepStrictEqual(growthOf(first, last), { hours: 2, viewsPerHour: 150, engagementsPerHour: 3 })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const growthOf = (first: MetricPoint, last: MetricPoint) => {
  const hours = (last.at - first.at) / HOUR
  if (hours * 60 < MIN_GROWTH_MINUTES) return undefined
  const engagements = (point: MetricPoint) =>
    point.likes + point.replies + point.reposts + point.quotes + point.bookmarks
  return {
    hours,
    viewsPerHour: first.views === null || last.views === null ? null : (last.views - first.views) / hours,
    engagementsPerHour: (engagements(last) - engagements(first)) / hours
  }
}
