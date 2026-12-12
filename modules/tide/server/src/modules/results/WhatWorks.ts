import type { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId, XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { type BestTimesGrid, bestTimesGridOf } from "@envoyos/tide-domain/results/BestTimes"
import { ByTag, byTagOf, type TaggedOutcome } from "@envoyos/tide-domain/results/ByTag"
import { median } from "@envoyos/tide-domain/results/Median"
import { isRepurposable } from "@envoyos/tide-domain/results/Repurpose"
import { type SourceStat, sourceStatsOf } from "@envoyos/tide-domain/suggestions/SourceStats"
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { postAnalytics } from "../analytics/tables.ts"
import { PostCards } from "../posts/PostCards.ts"
import { posts } from "../posts/tables.ts"
import { suggestions } from "../suggestions/tables.ts"
import { postTags } from "../tags/tables.ts"
import { Results } from "./Results.ts"

/**
 * What one of the account's own posts did, as `byTag` and best times read it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface OwnOutcome extends TaggedOutcome {
  readonly at: DateTime.Utc
}

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Repurposing reads 90 days of posts against the median of the last 28, final at 72 hours. */
const REPURPOSE_DAYS = 90
const MEDIAN_DAYS = 28
const FINAL_HOURS = 72

/** Best times read the account's own posts over this many days, and its audience over fewer. */
const BEST_TIMES_DAYS = 90
const AUDIENCE_DAYS = 28

const sumOf = (counts: { likes: number; replies: number; reposts: number; quotes: number; bookmarks: number }) =>
  counts.likes + counts.replies + counts.reposts + counts.quotes + counts.bookmarks

/**
 * What works for an account: its own posts by tag over 28 or 90 days, its suggestions by kind and source, and when to
 * post. Only a verified account has posts of its own; posts deleted on X and reposts don't count.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class WhatWorks extends Context.Service<WhatWorks, {
  readonly byTag: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days: number }
  ) => Effect.Effect<ByTag, NotFound>
  readonly sources: (
    userId: UserId,
    query: { readonly account?: AccountId | undefined; readonly days: number }
  ) => Effect.Effect<ReadonlyArray<SourceStat>, NotFound>
  /** When to post: own posts of 90 days by hour, weighted by 28 days of the audience, in the user's time zone. */
  readonly bestTimes: (
    userId: UserId,
    query: { readonly account: AccountId }
  ) => Effect.Effect<BestTimesGrid, NotFound>
  /** Own posts worth repurposing (`isRepurposable`), the best first. */
  readonly repurposable: (
    userId: UserId,
    query: { readonly account: AccountId }
  ) => Effect.Effect<
    ReadonlyArray<{ readonly card: PostCard; readonly relativeImpressions: number; readonly ageDays: number }>,
    NotFound
  >
  /** The account's own posts in `days` with their latest numbers and tags, newest first. */
  readonly outcomes: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days: number }
  ) => Effect.Effect<ReadonlyArray<OwnOutcome>, NotFound>
}>()("@envoyos/tide-server/WhatWorks") {
  static readonly layer = Layer.effect(
    WhatWorks,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const results = yield* Results
      const cards = yield* PostCards

      // When each of the user's posts was last repurposed, from the suggestions that link to it: read once, not per post.
      const lastRepurposed = Effect.fnUntraced(function*(userId: UserId) {
        const rows = yield* db.select({ links: suggestions.links, at: suggestions.createdAt }).from(suggestions)
          .where(and(
            eq(suggestions.userId, userId as `user_${string}`),
            sql`${suggestions.links} @> '[{"type":"repurposes"}]'::jsonb`
          )).pipe(Effect.orDie)
        const last = new Map<string, number>()
        for (const row of rows) {
          for (const link of row.links ?? []) {
            if (link.type === "repurposes") {
              last.set(link.id, Math.max(last.get(link.id) ?? 0, row.at.epochMilliseconds))
            }
          }
        }
        return last
      })

      const outcomes = Effect.fn("WhatWorks.outcomes")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days: number }
      ) {
        const account = yield* accounts.get(userId, query.account)
        if (account.verifiedAt === null || account.xUserId === null) return []
        const owner = userId as `user_${string}`
        const since = DateTime.subtractDuration(yield* DateTime.now, Duration.days(query.days))

        // Each post's latest analytics for the account, read once.
        const latest = db.selectDistinctOn([postAnalytics.xPostId], {
          xPostId: postAnalytics.xPostId,
          impressions: postAnalytics.impressions,
          metrics: postAnalytics.metrics
        }).from(postAnalytics).where(and(
          eq(postAnalytics.userId, owner),
          eq(postAnalytics.accountId, account.id as `account_${string}`)
        )).orderBy(postAnalytics.xPostId, desc(postAnalytics.capturedAt)).as("latest")

        const repurposed = yield* lastRepurposed(userId)
        const rows = yield* db.select({
          xPostId: posts.xPostId,
          post: posts.post,
          hook: postTags.hook,
          format: postTags.format,
          topics: postTags.topics,
          length: postTags.length,
          impressions: latest.impressions,
          metrics: latest.metrics
        }).from(posts)
          .leftJoin(postTags, and(eq(postTags.userId, posts.userId), eq(postTags.xPostId, posts.xPostId)))
          .leftJoin(latest, eq(latest.xPostId, posts.xPostId))
          .where(and(
            eq(posts.userId, owner),
            eq(posts.authorXUserId, account.xUserId),
            gte(posts.createdAt, since),
            isNull(posts.deletedAt),
            sql`${posts.post}->>'repostOf' is null`
          )).orderBy(desc(posts.createdAt)).pipe(Effect.orDie)

        return rows.map((row): OwnOutcome => ({
          postId: row.xPostId as XPostId,
          at: row.post.createdAt,
          kind: row.post.replyTo === null ? "original" : "reply",
          tags: row.hook === null || row.format === null || row.topics === null || row.length === null
            ? null
            : { hook: row.hook, format: row.format, topics: row.topics, length: row.length },
          repurposed: repurposed.has(row.xPostId),
          // Without analytics, a post's views and counts stand in for them.
          impressions: row.impressions ?? row.post.counts.views ?? 0,
          engagements: row.metrics?.["Engagements"] ?? sumOf(row.post.counts),
          follows: row.metrics?.["Follows"] ?? 0
        }))
      })

      const byTag = Effect.fn("WhatWorks.byTag")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days: number }
      ) {
        return new ByTag(byTagOf(yield* outcomes(userId, query)))
      })

      const sources = Effect.fn("WhatWorks.sources")(function*(
        userId: UserId,
        query: { readonly account?: AccountId | undefined; readonly days: number }
      ) {
        if (query.account !== undefined) yield* accounts.get(userId, query.account)
        const since = DateTime.subtractDuration(yield* DateTime.now, Duration.days(query.days))
        const rows = yield* db.select({
          kind: suggestions.kind,
          origin: suggestions.origin,
          status: suggestions.status,
          relative: sql<number | null>`(${suggestions.outcome}->'relative'->>'impressions')::float8`
        }).from(suggestions).where(and(
          eq(suggestions.userId, userId as `user_${string}`),
          query.account === undefined ? undefined : eq(suggestions.accountId, query.account as `account_${string}`),
          gte(suggestions.createdAt, since)
        )).pipe(Effect.orDie)
        return sourceStatsOf(rows)
      })

      const bestTimes = Effect.fn("WhatWorks.bestTimes")(function*(
        userId: UserId,
        query: { readonly account: AccountId }
      ) {
        const own = yield* outcomes(userId, { account: query.account, days: BEST_TIMES_DAYS })
        const { heatmap, timeZone } = yield* results.audience(userId, { account: query.account, days: AUDIENCE_DAYS })
        const usual = new Map((["original", "reply"] as const).map((kind) => [
          kind,
          median(own.filter((post) => post.kind === kind).map((post) => post.impressions))
        ]))
        const posted = own.flatMap((post) => {
          const base = usual.get(post.kind)
          if (base === null || base === undefined || base === 0) return []
          const parts = DateTime.toParts(DateTime.makeZonedUnsafe(post.at, { timeZone }))
          return [{ weekday: parts.weekDay, hour: parts.hour, relativeImpressions: post.impressions / base }]
        })
        return bestTimesGridOf({ posts: posted, audience: heatmap, timeZone })
      })

      const repurposable = Effect.fn("WhatWorks.repurposable")(function*(
        userId: UserId,
        query: { readonly account: AccountId }
      ) {
        const now = yield* DateTime.now
        const own = yield* outcomes(userId, { account: query.account, days: REPURPOSE_DAYS })
        const recent = own.filter((post) => now.epochMilliseconds - post.at.epochMilliseconds <= MEDIAN_DAYS * DAY)
        const usual = new Map((["original", "reply"] as const).map((kind) => [
          kind,
          median(recent.filter((post) => post.kind === kind).map((post) => post.impressions))
        ]))
        const owner = userId as `user_${string}`
        // What matched a suggestion has its relative outcome; and when each post was last repurposed.
        const matched = own.length === 0 ? [] : yield* db.select({
          postId: suggestions.postedPostId,
          relative: sql<number | null>`(${suggestions.outcome}->'relative'->>'impressions')::float8`
        }).from(suggestions).where(and(
          eq(suggestions.userId, owner),
          eq(suggestions.accountId, query.account as `account_${string}`),
          eq(suggestions.status, "posted")
        )).pipe(Effect.orDie)
        const lastRepurposedAt = yield* lastRepurposed(userId)

        const candidates = own.flatMap((post) => {
          const base = usual.get(post.kind)
          const relative = matched.find((row) => row.postId === post.postId)?.relative ??
            (base === null || base === undefined || base === 0 ? null : post.impressions / base)
          if (relative === null) return []
          const age = now.epochMilliseconds - post.at.epochMilliseconds
          const last = lastRepurposedAt.get(post.postId)
          const fits = isRepurposable({
            relativeImpressions: relative,
            final: age >= FINAL_HOURS * HOUR,
            ageDays: Math.floor(age / DAY),
            lastRepurposedDaysAgo: last === undefined ? null : Math.floor((now.epochMilliseconds - last) / DAY)
          })
          return fits ? [{ postId: post.postId, relativeImpressions: relative, ageDays: Math.floor(age / DAY) }] : []
        }).sort((a, b) => b.relativeImpressions - a.relativeImpressions)
        const found = yield* cards.cards(userId, candidates.map((each) => each.postId))
        return candidates.flatMap(({ postId, ...rest }) => {
          const card = found.get(postId)
          return card === undefined ? [] : [{ card, ...rest }]
        })
      })

      return WhatWorks.of({ byTag, sources, outcomes, bestTimes, repurposable })
    })
  )
}
