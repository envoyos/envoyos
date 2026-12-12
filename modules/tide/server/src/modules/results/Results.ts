import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { type InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { MetricSnapshot } from "@envoyos/tide-domain/library/PostCard"
import { bestTimesOf } from "@envoyos/tide-domain/results/BestTimes"
import { patternsOf, type PostOutcome } from "@envoyos/tide-domain/results/Patterns"
import { AnalyticsPoint, Audience, Growth, Patterns, PostResult, PostStory } from "@envoyos/tide-domain/results/Results"
import { PostTags } from "@envoyos/tide-domain/tags/Tags"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { before, cursorOf, DEFAULT_PAGE_SIZE, type Page, pageOf } from "../../platform/db/Keyset.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { accountDaily, audienceBreakdown, audienceHourly, postAnalytics, videoDaily } from "../analytics/tables.ts"
import { interactions } from "../engagement/tables.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { peopleSnapshots } from "../people/tables.ts"
import { PostCards } from "../posts/PostCards.ts"
import { postMetrics, posts } from "../posts/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { postTags } from "../tags/tables.ts"
import { Topics } from "../topics/Topics.ts"

const DEFAULT_DAYS = { patterns: 90, audience: 28, growth: 90 }
const HOUR = 3_600_000
/** The best hours to post: three, at least three hours apart. */
const BEST_TIMES = { count: 3, gapHours: 3 }
/** The posts that brought the most follows, at most. */
const MARKERS = 5
/** X's audience heatmap counts likes by hour; its breakdowns are read by impressions ("Displayed"). */
const HEATMAP_METRIC = "Likes"
const BREAKDOWN_METRIC = "Displayed"

const formatOf = (post: XPost): PostOutcome["format"] => {
  if (post.article !== null) return "article"
  if (post.poll !== null) return "poll"
  if (post.media.some((media) => media.kind !== "photo")) return "video"
  if (post.media.length > 0) return "image"
  if (post.card !== null || post.entities.urls.length > 0) return "link"
  return "text"
}

const sumOf = (post: XPost) =>
  post.counts.likes + post.counts.replies + post.counts.reposts + post.counts.quotes + post.counts.bookmarks

/**
 * How one of the user's accounts' own posts did, from X's analytics pages and the posts' counts: its posts with 24 and
 * 72 hour checkpoints, a post's story, patterns against its median, its audience and its follower growth. An account
 * not verified (or never seen) has no posts of its own yet: it answers empty.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Results extends Context.Service<Results, {
  readonly posts: (userId: UserId, query: {
    readonly account: AccountId
    readonly since?: DateTime.Utc | undefined
    readonly pageSize?: number | undefined
    readonly pageToken?: string | undefined
  }) => Effect.Effect<Page<PostResult>, NotFound | InvalidRequest>
  /** One of the user's own posts (by any of their verified accounts) in full. */
  readonly post: (userId: UserId, xPostId: string) => Effect.Effect<PostStory, NotFound>
  readonly patterns: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days?: number | undefined }
  ) => Effect.Effect<Patterns, NotFound>
  readonly audience: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days?: number | undefined }
  ) => Effect.Effect<Audience, NotFound>
  readonly growth: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days?: number | undefined }
  ) => Effect.Effect<Growth, NotFound>
}>()("@envoyos/tide-server/Results") {
  static readonly layer = Layer.effect(
    Results,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const cards = yield* PostCards
      const topics = yield* Topics
      const settings = yield* UserSettings

      // The account's X id when it is verified: only then are posts by that id the user's own.
      const ownId = (account: Account) => account.verifiedAt === null ? null : account.xUserId

      const analyticsOf = Effect.fnUntraced(function*(userId: UserId, account: AccountId, ids: ReadonlyArray<string>) {
        if (ids.length === 0) return new Map<string, Array<AnalyticsPoint>>()
        const rows = yield* db.select().from(postAnalytics).where(and(
          eq(postAnalytics.userId, userId as `user_${string}`),
          eq(postAnalytics.accountId, account as `account_${string}`),
          inArray(postAnalytics.xPostId, [...ids])
        )).orderBy(asc(postAnalytics.capturedAt)).pipe(Effect.orDie)
        const byPost = new Map<string, Array<AnalyticsPoint>>()
        for (const row of rows) {
          const points = byPost.get(row.xPostId) ?? []
          points.push(new AnalyticsPoint({ at: row.capturedAt, impressions: row.impressions, metrics: row.metrics }))
          byPost.set(row.xPostId, points)
        }
        return byPost
      })

      const ownPostsSince = Effect.fnUntraced(function*(userId: UserId, xUserId: string, since: DateTime.Utc) {
        return yield* db.select({ post: posts.post }).from(posts).where(and(
          eq(posts.userId, userId as `user_${string}`),
          eq(posts.authorXUserId, xUserId),
          gte(posts.createdAt, since)
        )).orderBy(desc(posts.createdAt)).pipe(Effect.map((rows) => rows.map((row) => row.post)), Effect.orDie)
      })

      const windowStart = (days: number) =>
        Effect.map(DateTime.now, (now) => DateTime.subtractDuration(now, Duration.days(days)))

      const postsOf = Effect.fn("Results.posts")(function*(userId: UserId, query: {
        readonly account: AccountId
        readonly since?: DateTime.Utc | undefined
        readonly pageSize?: number | undefined
        readonly pageToken?: string | undefined
      }) {
        const account = yield* accounts.get(userId, query.account)
        const cursor = yield* cursorOf(query.pageToken)
        const size = query.pageSize ?? DEFAULT_PAGE_SIZE
        const me = ownId(account)
        if (me === null) return { items: [], nextPageToken: null }

        const rows = yield* db.select({ xPostId: posts.xPostId, at: posts.createdAt }).from(posts).where(and(
          eq(posts.userId, userId as `user_${string}`),
          eq(posts.authorXUserId, me),
          query.since === undefined ? undefined : gte(posts.createdAt, query.since),
          before(posts.createdAt, posts.xPostId, cursor)
        )).orderBy(desc(posts.createdAt), desc(posts.xPostId)).limit(size + 1).pipe(Effect.orDie)
        const ids = rows.slice(0, size).map((row) => row.xPostId)
        const found = yield* cards.cards(userId, ids)
        const analytics = yield* analyticsOf(userId, query.account, ids)

        return pageOf(
          rows,
          size,
          (row) => ({ at: row.at.epochMilliseconds, key: row.xPostId }),
          (page) =>
            page.flatMap((row) => {
              const card = found.get(row.xPostId)
              if (card === undefined) return []
              const points = analytics.get(row.xPostId) ?? []
              const after = (hours: number) =>
                points.find((point) => point.at.epochMilliseconds - row.at.epochMilliseconds >= hours * HOUR) ?? null
              return [
                new PostResult({
                  card,
                  latest: points[points.length - 1] ?? null,
                  after24h: after(24),
                  after72h: after(72)
                })
              ]
            })
        )
      })

      const post = Effect.fn("Results.post")(function*(userId: UserId, xPostId: string) {
        const owner = userId as `user_${string}`
        const card = (yield* cards.cards(userId, [xPostId])).get(xPostId)
        const account = card === undefined
          ? undefined
          : (yield* accounts.list(userId)).find((candidate) => ownId(candidate) === card.post.authorId)
        if (card === undefined || account === undefined) return yield* new NotFound({ resource: "post", id: xPostId })

        const metrics = yield* db.select().from(postMetrics).where(
          and(eq(postMetrics.userId, owner), eq(postMetrics.xPostId, xPostId))
        ).orderBy(asc(postMetrics.capturedAt)).pipe(Effect.orDie)
        const engaged = yield* db.select().from(interactions).where(and(
          eq(interactions.userId, owner),
          eq(interactions.accountId, account.id as `account_${string}`),
          eq(interactions.xPostId, xPostId)
        )).orderBy(desc(interactions.at)).pipe(Effect.orDie)
        const people = yield* cards.people(userId, engaged.map((row) => row.xUserId))
        const [tagged] = yield* db.select().from(postTags).where(
          and(eq(postTags.userId, owner), eq(postTags.xPostId, xPostId))
        ).pipe(Effect.orDie)

        return new PostStory({
          card,
          analytics: (yield* analyticsOf(userId, account.id, [xPostId])).get(xPostId) ?? [],
          metrics: metrics.map(({ capturedAt, ...counts }) => new MetricSnapshot({ at: capturedAt, ...counts })),
          engagers: engaged.flatMap((row) => {
            const person = people.get(row.xUserId)
            return person === undefined ? [] : [{ person, kind: row.kind, at: row.at }]
          }),
          tags: tagged === undefined ? null : new PostTags({
            hook: tagged.hook,
            format: tagged.format,
            topics: [...tagged.topics],
            length: tagged.length,
            byOwner: tagged.by.kind === "owner",
            taggedAt: tagged.taggedAt
          })
        })
      })

      const patterns = Effect.fn("Results.patterns")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days?: number | undefined }
      ) {
        const account = yield* accounts.get(userId, query.account)
        const me = ownId(account)
        if (me === null) return new Patterns(patternsOf([]))
        const { timeZone } = yield* settings.get(userId)

        const own = yield* ownPostsSince(userId, me, yield* windowStart(query.days ?? DEFAULT_DAYS.patterns))
        const ids = own.map((post) => post.id)
        const analytics = yield* analyticsOf(userId, query.account, ids)
        const onTopics = yield* topics.of(userId, (yield* memory.brief(userId, account.id)).pillars, ids)
        // Reposts aren't the account's writing; without analytics, a post's views and counts stand in for them.
        const outcomes = own.filter((post) => post.repostOf === null).map((post): PostOutcome => {
          const latest = analytics.get(post.id)?.at(-1)
          const parts = DateTime.toParts(DateTime.makeZonedUnsafe(post.createdAt, { timeZone }))
          return {
            format: formatOf(post),
            topics: onTopics.get(post.id) ?? [],
            length: [...post.text].length,
            hour: parts.hour,
            weekday: parts.weekDay,
            hasLink: post.card !== null || post.entities.urls.length > 0,
            isReply: post.replyTo !== null,
            impressions: latest?.impressions ?? post.counts.views ?? 0,
            engagements: latest?.metrics["Engagements"] ?? sumOf(post)
          }
        })
        return new Patterns(patternsOf(outcomes))
      })

      const audience = Effect.fn("Results.audience")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days?: number | undefined }
      ) {
        yield* accounts.get(userId, query.account)
        const owner = userId as `user_${string}`
        const account = query.account as `account_${string}`
        const since = yield* windowStart(query.days ?? DEFAULT_DAYS.audience)
        const { timeZone } = yield* settings.get(userId)

        const hourly = yield* db.select().from(audienceHourly).where(and(
          eq(audienceHourly.userId, owner),
          eq(audienceHourly.accountId, account),
          eq(audienceHourly.metric, HEATMAP_METRIC),
          gte(audienceHourly.hour, since)
        )).pipe(Effect.orDie)
        // Each hour of the week's average over the times it was seen.
        const slots = new Map<string, { weekday: number; hour: number; total: number; seen: number }>()
        for (const row of hourly) {
          const parts = DateTime.toParts(DateTime.makeZonedUnsafe(row.hour, { timeZone }))
          const key = `${parts.weekDay}:${parts.hour}`
          const slot = slots.get(key) ?? { weekday: parts.weekDay, hour: parts.hour, total: 0, seen: 0 }
          slot.total += row.count
          slot.seen += 1
          slots.set(key, slot)
        }
        const heatmap = [...slots.values()].map(({ hour, seen, total, weekday }) => ({
          weekday,
          hour,
          activity: total / seen
        }))
          .sort((a, b) => a.weekday - b.weekday || a.hour - b.hour)

        const { dimension, metric, value } = audienceBreakdown
        const breakdown = yield* db.select({
          dimension,
          metric,
          value,
          count: sql<number>`sum(${audienceBreakdown.count})`.mapWith(Number)
        })
          .from(audienceBreakdown).where(and(
            eq(audienceBreakdown.userId, owner),
            eq(audienceBreakdown.accountId, account),
            inArray(metric, [BREAKDOWN_METRIC, "Fav", "Share", "Bookmark", "Follow", "Reply", "Retweet", "ProfilePic"]),
            gte(audienceBreakdown.day, since)
          )).groupBy(dimension, metric, value).pipe(Effect.orDie)
        const parts = breakdown.filter((row) => row.metric === BREAKDOWN_METRIC).map(({ dimension, value, count }) => ({
          dimension,
          value,
          count
        }))

        return new Audience({
          timeZone,
          heatmap,
          bestTimes: bestTimesOf(heatmap, BEST_TIMES),
          byMetric: breakdown.filter((row) => row.metric !== BREAKDOWN_METRIC),
          breakdown: parts.sort((a, b) => a.dimension.localeCompare(b.dimension) || b.count - a.count)
        })
      })

      const growth = Effect.fn("Results.growth")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days?: number | undefined }
      ) {
        const account = yield* accounts.get(userId, query.account)
        const me = ownId(account)
        if (me === null) return new Growth({ followers: [], markers: [] })
        const since = yield* windowStart(query.days ?? DEFAULT_DAYS.growth)

        const owner = userId as `user_${string}`
        const id = query.account as `account_${string}`
        const activity = yield* db.select({
          day: accountDaily.day,
          metric: accountDaily.metric,
          count: accountDaily.count
        })
          .from(accountDaily).where(and(
            eq(accountDaily.userId, owner),
            eq(accountDaily.accountId, id),
            gte(accountDaily.day, since)
          )).pipe(Effect.orDie)
        const playback = yield* db.select({ day: videoDaily.day, metric: videoDaily.metric, count: videoDaily.count })
          .from(videoDaily).where(and(
            eq(videoDaily.userId, owner),
            eq(videoDaily.accountId, id),
            gte(videoDaily.day, since)
          )).pipe(Effect.orDie)
        // The overview splits each day's counts by verified status. The video series has its own metric names.
        const daily = new Map<number, { day: DateTime.Utc; metrics: Record<string, number> }>()
        for (const { count, day, metric } of [...activity, ...playback]) {
          const row = daily.get(day.epochMilliseconds) ??
            { day, metrics: Object.create(null) as Record<string, number> }
          row.metrics[metric] = (row.metrics[metric] ?? 0) + count
          daily.set(day.epochMilliseconds, row)
        }

        const snapshots = yield* db.select({ at: peopleSnapshots.capturedAt, followers: peopleSnapshots.followers })
          .from(
            peopleSnapshots
          ).where(and(
            eq(peopleSnapshots.userId, userId as `user_${string}`),
            eq(peopleSnapshots.xUserId, me),
            gte(peopleSnapshots.capturedAt, since)
          )).orderBy(asc(peopleSnapshots.capturedAt)).pipe(Effect.orDie)
        // A day's count is the last one seen that day (UTC).
        const days = new Map<string, { day: DateTime.Utc; followers: number }>()
        for (const snapshot of snapshots) {
          const day = DateTime.startOf(snapshot.at, "day")
          days.set(DateTime.formatIso(day), { day, followers: snapshot.followers })
        }

        const own = yield* ownPostsSince(userId, me, since)
        const analytics = yield* analyticsOf(userId, query.account, own.map((post) => post.id))
        const ranked = own.flatMap((post) => {
          const latest = analytics.get(post.id)?.at(-1)
          const follows = latest?.metrics["Follows"] ?? 0
          return latest === undefined || follows === 0
            ? []
            : [{ id: post.id, follows, impressions: latest.impressions }]
        }).sort((a, b) => b.follows - a.follows).slice(0, MARKERS)
        const found = yield* cards.cards(userId, ranked.map((marker) => marker.id))

        return new Growth({
          daily: [...daily.values()].sort((a, b) => a.day.epochMilliseconds - b.day.epochMilliseconds),
          followers: [...days.values()],
          markers: ranked.flatMap(({ follows, id, impressions }) => {
            const card = found.get(id)
            return card === undefined ? [] : [{ card, follows, impressions }]
          })
        })
      })

      return Results.of({ posts: postsOf, post, patterns, audience, growth })
    })
  )
}
