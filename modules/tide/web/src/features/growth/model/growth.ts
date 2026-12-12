// Growth's figures for a range of days, across the accounts shown: followers day by day, what the posts published in
// the range brought (impressions, engagements, profile visits) against the range before, the best hours of the
// audience's week, and the posts that reached furthest.
import type { XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { type ActivitySlot, bestTimesOf } from "@envoyos/tide-domain/results/BestTimes"
import type { Audience, Growth, PostResult } from "@envoyos/tide-domain/results/Results"
import { unescapeText } from "@envoyos/tide-domain/x/XPost"

import { activityOf } from "./activity.ts"

const DAY = 86_400_000

/** The range picker's choices, in days. */
export const RANGES = [7, 30, 90] as const

export type RangeDays = (typeof RANGES)[number]

/** One day of a series: when it starts (epoch milliseconds) and its value. */
export interface DayPoint {
  readonly day: number
  readonly value: number
}

/** A figure over the range: its value, its change against the range before as a fraction, and its days. */
export interface Stat {
  readonly value: number
  /** `null` when the range before can't be compared: nothing then, or not all of it was read. */
  readonly change: number | null
  readonly points: ReadonlyArray<DayPoint>
}

const dayOf = (epochMillis: number) => Math.floor(epochMillis / DAY) * DAY

/**
 * The accounts' followers summed, day by day, over the last `days` days that every account has a count for (an
 * account added later would otherwise show as a jump). Empty when any account has no counts.
 */
export const followersSeries = (growths: ReadonlyArray<Growth>, days: number): ReadonlyArray<DayPoint> => {
  if (growths.length === 0) return []
  const totals = new Map<number, { count: number; sum: number }>()
  for (const growth of growths) {
    for (const point of growth.followers) {
      const day = dayOf(point.day.epochMilliseconds)
      const total = totals.get(day) ?? { count: 0, sum: 0 }
      totals.set(day, { count: total.count + 1, sum: total.sum + point.followers })
    }
  }
  const shared = [...totals.entries()]
    .filter(([, total]) => total.count === growths.length)
    .map(([day, total]) => ({ day, value: total.sum }))
    .toSorted((a, b) => a.day - b.day)
  const last = shared.at(-1)?.day
  return last === undefined ? [] : shared.filter((point) => point.day > last - days * DAY)
}

/** The followers figure: the latest count, its change over the range, and the days behind it. */
export const followersStat = (series: ReadonlyArray<DayPoint>): Stat | null => {
  const first = series[0]
  const last = series.at(-1)
  if (first === undefined || last === undefined) return null
  return {
    value: last.value,
    change: series.length < 2 || first.value === 0 ? null : (last.value - first.value) / first.value,
    points: series
  }
}

/** What Growth counts of a post: X's analytics names, with its own counts standing in before any analytics. */
export type PostFigure = "impressions" | "engagements" | "profileVisits"

const figureOf = (result: PostResult, figure: PostFigure): number => {
  const latest = result.latest
  if (figure === "impressions") return latest?.impressions ?? result.card.post.counts.views ?? 0
  if (latest === null) return 0
  return latest.metrics[figure === "engagements" ? "Engagements" : "ProfileVisits"] ?? 0
}

/** The posts' figures over the range, and how many were published. */
export interface PostStats {
  readonly impressions: Stat
  readonly engagements: Stat
  readonly profileVisits: Stat
  readonly posts: Stat
}

/**
 * What the posts published in the last `days` days before `now` brought, each figure summed by the day the post went
 * out, against the posts of the `days` before. `complete` says whether the posts read reach back over both ranges; when
 * they don't, no change is given rather than a wrong one.
 */
export const postStats = (
  results: ReadonlyArray<PostResult>,
  days: number,
  now: number,
  complete: boolean
): PostStats => {
  const start = now - days * DAY
  const before = start - days * DAY
  const firstDay = dayOf(start)
  const inRange = results.filter((result) => result.card.post.createdAt.epochMilliseconds > start)
  const earlier = results.filter((result) => {
    const at = result.card.post.createdAt.epochMilliseconds
    return at > before && at <= start
  })

  const stat = (valueOf: (result: PostResult) => number): Stat => {
    const byDay = new Map<number, number>()
    for (const result of inRange) {
      const day = dayOf(result.card.post.createdAt.epochMilliseconds)
      byDay.set(day, (byDay.get(day) ?? 0) + valueOf(result))
    }
    const points = Array.from({ length: (dayOf(now) - firstDay) / DAY + 1 }, (_, index) => {
      const day = firstDay + index * DAY
      return { day, value: byDay.get(day) ?? 0 }
    })
    const value = inRange.reduce((sum, result) => sum + valueOf(result), 0)
    const previous = earlier.reduce((sum, result) => sum + valueOf(result), 0)
    return { value, change: !complete || previous === 0 ? null : (value - previous) / previous, points }
  }

  return {
    impressions: stat((result) => figureOf(result, "impressions")),
    engagements: stat((result) => figureOf(result, "engagements")),
    profileVisits: stat((result) => figureOf(result, "profileVisits")),
    posts: stat(() => 1)
  }
}

/** A row of the top posts table. */
export interface TopPost {
  readonly id: XPostId
  readonly card: PostCard
  /** The post's text as it shows. */
  readonly text: string
  readonly impressions: number
  readonly likes: number
  readonly replies: number
  readonly reposts: number
  /** Engagements over impressions, 0 to 1; `null` before any impression. */
  readonly rate: number | null
}

/** The posts published in the last `days` days before `now`, furthest reach first, the first `count`. */
export const topPosts = (
  results: ReadonlyArray<PostResult>,
  days: number,
  now: number,
  count: number
): ReadonlyArray<TopPost> =>
  results
    .filter((result) => result.card.post.createdAt.epochMilliseconds > now - days * DAY)
    .map((result): TopPost => {
      const { post } = result.card
      const impressions = figureOf(result, "impressions")
      const metric = (name: string, fallback: number) => result.latest?.metrics[name] ?? fallback
      return {
        id: post.id,
        card: result.card,
        text: unescapeText(Array.from(post.text).slice(post.displayRange[0], post.displayRange[1]).join("")),
        impressions,
        likes: metric("Likes", post.counts.likes),
        replies: metric("Replies", post.counts.replies),
        reposts: metric("Retweets", post.counts.reposts),
        rate: impressions === 0 ? null : figureOf(result, "engagements") / impressions
      }
    })
    .toSorted((a, b) => b.impressions - a.impressions)
    .slice(0, count)

/** The audiences' week, hour by hour, and its best hours to post. */
export interface Week {
  readonly slots: ReadonlyArray<ActivitySlot>
  readonly best: ReadonlyArray<ActivitySlot>
}

/**
 * The accounts' audiences on one week: each account's activity as a share of its own busiest hour, averaged, so a
 * large account doesn't drown a small one; the best three hours at least three apart, as the server picks them.
 */
export const audienceWeek = (audiences: ReadonlyArray<Audience>): Week => {
  const withData = audiences.filter((audience) => audience.heatmap.length > 0)
  if (withData.length === 0) return { slots: [], best: [] }
  const sums = new Map<number, number>()
  for (const audience of withData) {
    const peak = Math.max(...audience.heatmap.map((slot) => slot.activity))
    if (peak <= 0) continue
    for (const slot of audience.heatmap) {
      const key = slot.weekday * 24 + slot.hour
      sums.set(key, (sums.get(key) ?? 0) + slot.activity / peak)
    }
  }
  const slots = [...sums.entries()].map(([key, sum]) => ({
    weekday: Math.floor(key / 24),
    hour: key % 24,
    activity: sum / withData.length
  }))
  return { slots, best: bestTimesOf(slots, { count: 3, gapHours: 3 }) }
}

/** Everything Growth shows for a range. */
export interface GrowthView {
  readonly activity: ReturnType<typeof activityOf>
  readonly engagementRate: number | null
  readonly limited: boolean
  /** `null` until a capture of the profile shows a count. */
  readonly followers: Stat | null
  readonly posts: PostStats
  readonly week: Week
  readonly top: ReadonlyArray<TopPost>
}

/** What each account shown brought, read together. */
export interface AccountReads {
  readonly accountId: string
  readonly growth: Growth
  readonly posts: { readonly items: ReadonlyArray<PostResult>; readonly nextPageToken: string | null }
  readonly audience: Audience
}

/**
 * Growth over the last `days` days before `now`, across `accounts`. The posts read go back far enough to compare with
 * the range before when each account's list ended, or reached past that range's start.
 */
export const growthView = (accounts: ReadonlyArray<AccountReads>, days: RangeDays, now: number): GrowthView => {
  const results = accounts.flatMap((account) => account.posts.items)
  const complete = accounts.every(({ posts }) =>
    posts.nextPageToken === null ||
    (posts.items.at(-1)?.card.post.createdAt.epochMilliseconds ?? now) <= now - 2 * days * DAY
  )
  const measured = results.flatMap((result) =>
    result.card.post.createdAt.epochMilliseconds > now - days * DAY && result.latest ? [result.latest] : []
  )
  const impressions = measured.reduce((sum, post) => sum + post.impressions, 0)
  return {
    activity: activityOf(accounts.map((account) => account.growth), days, now),
    engagementRate: impressions
      ? measured.reduce((sum, post) => sum + (post.metrics["Engagements"] ?? 0), 0) / impressions
      : null,
    limited: accounts.some(({ posts }) =>
      posts.nextPageToken !== null &&
      (posts.items.at(-1)?.card.post.createdAt.epochMilliseconds ?? now) > now - days * DAY
    ),
    followers: followersStat(followersSeries(accounts.map((account) => account.growth), days)),
    posts: postStats(results, days, now, complete),
    week: audienceWeek(accounts.map((account) => account.audience)),
    top: topPosts(results, days, now, 10)
  }
}
