import type { NotFound } from "@envoyos/tide-domain/Errors"
import { FeedMix, NicheScore, Recommended, TrendSeen } from "@envoyos/tide-domain/feeds/Feeds"
import { NICHE_POSTS, nicheOf } from "@envoyos/tide-domain/feeds/Niche"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { and, count, desc, eq, gte, max, min, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { recommendations, relationships } from "../people/tables.ts"
import { PostCards } from "../posts/PostCards.ts"
import { posts, sightings } from "../posts/tables.ts"
import { Topics } from "../topics/Topics.ts"
import { trends } from "../trends/tables.ts"

const DEFAULT_DAYS = { mix: 7, trends: 1, recommendations: 30 }
/**
 * The mix reads at most the latest this many For You sightings in its window: enough for its shares to hold, and a
 * bound on its cost however much someone scrolls.
 */
const MIX_SIGHTINGS = 20_000

/** The accounts X pushed most, at most. */
const PUSHED = 10

type Window = { readonly account: AccountId; readonly days?: number | undefined }

/**
 * What X shows one of the user's accounts: the mix of its For You (from people it follows, recommended, promoted; by
 * its pillars; the accounts pushed most), the trends it saw, the people X recommended, and its niche score.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Feeds extends Context.Service<Feeds, {
  readonly mix: (userId: UserId, query: Window) => Effect.Effect<FeedMix, NotFound>
  readonly trends: (userId: UserId, query: Window) => Effect.Effect<ReadonlyArray<TrendSeen>, NotFound>
  readonly recommendations: (userId: UserId, query: Window) => Effect.Effect<ReadonlyArray<Recommended>, NotFound>
  readonly niche: (userId: UserId, account: AccountId) => Effect.Effect<NicheScore, NotFound>
}>()("@envoyos/tide-server/Feeds") {
  static readonly layer = Layer.effect(
    Feeds,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const cards = yield* PostCards
      const topics = yield* Topics

      const since = (days: number) =>
        Effect.map(DateTime.now, (now) => DateTime.subtractDuration(now, Duration.days(days)))

      const mix = Effect.fn("Feeds.mix")(function*(userId: UserId, query: Window) {
        const account = yield* accounts.get(userId, query.account)
        const { pillars } = yield* memory.brief(userId, account.id)
        const owner = userId as `user_${string}`
        const id = query.account as `account_${string}`
        const from = yield* since(query.days ?? DEFAULT_DAYS.mix)

        // For You's posts in the window (its latest sightings), each once with whether it was ever an ad; then, per author, how many, how many
        // from people the account follows, how many ads, and how many about each pillar. Rows per author, not per post.
        const latest = db.select({ xPostId: sightings.xPostId, promoted: sightings.promoted }).from(sightings).where(
          and(
            eq(sightings.userId, owner),
            eq(sightings.accountId, id),
            eq(sightings.surface, "forYou"),
            gte(sightings.servedAt, from)
          )
        ).orderBy(desc(sightings.servedAt)).limit(MIX_SIGHTINGS).as("latest")
        const served = db.select({
          xPostId: latest.xPostId,
          promoted: sql<boolean>`bool_or(${latest.promoted})`.as("promoted")
        }).from(latest).groupBy(latest.xPostId).as("served")
        const authors = db.select({
          author: sql<string>`${posts.authorXUserId}`.as("author"),
          posts: sql<number>`count(*)::int`.as("posts"),
          promoted: sql<number>`count(*) filter (where ${served.promoted})::int`.as("promoted"),
          topics: (pillars.length === 0 ? sql<Array<number>>`array[]::int[]` : sql<Array<number>>`array[${
            sql.join(
              pillars.map((pillar) =>
                sql`count(*) filter (where ${posts.search} @@ plainto_tsquery('english', ${pillar}))::int`
              ),
              sql`, `
            )
          }]`).as("topics")
        }).from(served).innerJoin(posts, and(eq(posts.userId, owner), eq(posts.xPostId, served.xPostId))).groupBy(
          posts.authorXUserId
        ).as("authors")
        // Relationships joined per author, after grouping: thousands of rows, not one per post.
        const grouped = yield* db.select({
          author: authors.author,
          posts: authors.posts,
          promoted: authors.promoted,
          topics: authors.topics,
          following: sql<boolean>`coalesce(${relationships.following}, false)`
        }).from(authors).leftJoin(
          relationships,
          and(
            eq(relationships.userId, owner),
            eq(relationships.accountId, id),
            eq(relationships.xUserId, authors.author)
          )
        ).pipe(Effect.orDie)
        const byAuthor = grouped.map((row) => ({ ...row, followed: row.following ? row.posts - row.promoted : 0 }))

        const sum = (pick: (row: (typeof byAuthor)[number]) => number) =>
          byAuthor.reduce((total, row) => total + pick(row), 0)
        const all = sum((row) => row.posts)
        const followedPosts = sum((row) => row.followed)
        const promoted = sum((row) => row.promoted)
        // Accounts X pushed: authors the account doesn't follow, by their posts that weren't ads.
        const pushedRows = byAuthor.flatMap((row) => {
          const organic = row.posts - row.promoted - row.followed
          return !row.following && organic > 0 ? [{ author: row.author, posts: organic }] : []
        }).sort((a, b) => b.posts - a.posts || (a.author < b.author ? -1 : 1)).slice(0, PUSHED)
        const profiles = yield* cards.people(userId, pushedRows.map((row) => row.author))

        return new FeedMix({
          posts: all,
          followed: followedPosts,
          recommended: all - followedPosts - promoted,
          promoted,
          topics: pillars.map((topic, index) => ({ topic, posts: sum((row) => row.topics[index] ?? 0) })),
          pushed: pushedRows.flatMap((row) => {
            const person = profiles.get(row.author)
            return person === undefined ? [] : [{ person, posts: row.posts }]
          })
        })
      })

      const trendsOf = Effect.fn("Feeds.trends")(function*(userId: UserId, query: Window) {
        yield* accounts.get(userId, query.account)
        const rows = yield* db.select({
          name: trends.name,
          context: max(trends.context),
          promoted: sql<boolean>`bool_or(${trends.promoted})`,
          firstSeenAt: min(trends.at),
          lastSeenAt: max(trends.at),
          bestPosition: min(trends.position),
          times: count()
        }).from(trends).where(and(
          eq(trends.userId, userId as `user_${string}`),
          eq(trends.accountId, query.account as `account_${string}`),
          gte(trends.at, yield* since(query.days ?? DEFAULT_DAYS.trends))
        )).groupBy(trends.name).orderBy(min(trends.position), desc(count()), trends.name).pipe(Effect.orDie)

        return rows.map((row) =>
          new TrendSeen({
            name: row.name,
            context: row.context,
            promoted: row.promoted,
            firstSeenAt: row.firstSeenAt!,
            lastSeenAt: row.lastSeenAt!,
            bestPosition: row.bestPosition!,
            times: row.times
          })
        )
      })

      const recommended = Effect.fn("Feeds.recommendations")(function*(userId: UserId, query: Window) {
        yield* accounts.get(userId, query.account)
        const owner = userId as `user_${string}`
        const id = query.account as `account_${string}`
        const rows = yield* db.select({
          xUserId: recommendations.xUserId,
          times: count(),
          lastAt: max(recommendations.at),
          follows: sql<boolean>`coalesce(bool_or(${relationships.following}), false)`
        }).from(recommendations).leftJoin(
          relationships,
          and(
            eq(relationships.userId, recommendations.userId),
            eq(relationships.accountId, recommendations.accountId),
            eq(relationships.xUserId, recommendations.xUserId)
          )
        ).where(and(
          eq(recommendations.userId, owner),
          eq(recommendations.accountId, id),
          gte(recommendations.at, yield* since(query.days ?? DEFAULT_DAYS.recommendations))
        )).groupBy(recommendations.xUserId).orderBy(desc(count()), desc(max(recommendations.at))).pipe(Effect.orDie)
        const profiles = yield* cards.people(userId, rows.map((row) => row.xUserId))

        return rows.flatMap((row) => {
          const person = profiles.get(row.xUserId)
          return person === undefined
            ? []
            : [new Recommended({ person, times: row.times, lastAt: row.lastAt!, follows: row.follows })]
        })
      })

      const niche = Effect.fn("Feeds.niche")(function*(userId: UserId, accountId: AccountId) {
        const account = yield* accounts.get(userId, accountId)
        const { pillars } = yield* memory.brief(userId, account.id)
        const empty = new NicheScore({ pillars, ...nicheOf([]), latest: [] })
        if (account.verifiedAt === null || account.xUserId === null) return empty

        // The latest originals: not replies, not reposts.
        const latest = yield* db.select({ id: posts.xPostId }).from(posts).where(and(
          eq(posts.userId, userId as `user_${string}`),
          eq(posts.authorXUserId, account.xUserId),
          sql`${posts.post}->'replyTo' = 'null'::jsonb`,
          sql`${posts.post}->'repostOf' = 'null'::jsonb`
        )).orderBy(desc(posts.createdAt)).limit(NICHE_POSTS).pipe(Effect.orDie)
        const ids = latest.map((row) => row.id)
        const onTopics = yield* topics.of(userId, pillars, ids)
        const found = yield* cards.cards(userId, ids)
        const shown = ids.flatMap((id) => {
          const card = found.get(id)
          return card === undefined ? [] : [{ card, onTopic: onTopics.has(id) }]
        })

        return new NicheScore({
          pillars,
          ...nicheOf(shown.map((post) => post.onTopic)),
          latest: shown
        })
      })

      return Feeds.of({ mix, trends: trendsOf, recommendations: recommended, niche })
    })
  )
}
