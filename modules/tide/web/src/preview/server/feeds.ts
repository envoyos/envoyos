// The mock API's feeds group: what X showed each account. Its For You mix over a window (followed, recommended and
// promoted, the topics and the accounts X pushed), the trends it saw through the day, who X suggested it follow, and
// how focused its own posts are.
import { TideApi } from "@envoyos/tide-domain/Api"
import { FeedMix, NicheScore, Recommended, TrendSeen } from "@envoyos/tide-domain/feeds/Feeds"
import { nicheOf } from "@envoyos/tide-domain/feeds/Niche"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import type { CastAccount } from "../world/cast.ts"
import { peopleOn, personProfile } from "../world/people.ts"
import type { PostRecord } from "../world/posts.ts"
import { capturedFor, ownPosts, pillarsOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const HOUR = 3_600_000

const feedOf = (posts: ReadonlyArray<PostRecord>) =>
  posts.filter((record) => record.own === null && record.surface !== "notifications")

interface TrendSeed {
  readonly name: string
  readonly context: string | null
  readonly promoted?: boolean
  /** Hours ago it was first and last seen today. */
  readonly from: number
  readonly to: number
}

/** The trends each topic's accounts see over a day: some all day, some for an hour, one paid for. */
const TRENDS: Readonly<Record<CastAccount["topic"], ReadonlyArray<TrendSeed>>> = {
  indie: [
    { name: "#buildinpublic", context: "Trending in Technology", from: 22, to: 0.5 },
    { name: "TypeScript 7", context: "Technology", from: 16, to: 3 },
    { name: "Stripe", context: "Business and finance", from: 11, to: 6 },
    { name: "#indiehackers", context: null, from: 9, to: 1 },
    { name: "Bootstrapped", context: "Trending in Technology", from: 7, to: 4.5 },
    { name: "Ship faster with Linear", context: null, promoted: true, from: 5, to: 2 },
    { name: "Vercel", context: "Technology", from: 3, to: 0.2 }
  ],
  launch: [
    { name: "Product Hunt", context: "Trending in Technology", from: 20, to: 0.3 },
    { name: "#launch", context: null, from: 14, to: 7 },
    { name: "Pricing", context: "Business and finance", from: 12, to: 2 },
    { name: "Y Combinator", context: "Business and finance", from: 8, to: 5 },
    { name: "Grow with HubSpot", context: null, promoted: true, from: 6, to: 3 },
    { name: "Notion", context: "Technology", from: 4, to: 0.5 }
  ],
  design: [
    { name: "Figma", context: "Trending in Design", from: 21, to: 1 },
    { name: "#designsystems", context: null, from: 13, to: 8 },
    { name: "Config", context: "Design", from: 10, to: 2 },
    { name: "Inter", context: "Design", from: 6, to: 4 },
    { name: "Try Framer free", context: null, promoted: true, from: 5, to: 1.5 }
  ]
}

export const FeedsHandlers = HttpApiBuilder.group(
  TideApi,
  "feeds",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      // The captured feed stands for a day of it; a longer window scales it, as more days hold more of the same.
      mix: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const posts = feedOf(capturedFor(preview.world, query.account))
          if (posts.length === 0) {
            return new FeedMix({ posts: 0, followed: 0, recommended: 0, promoted: 0, topics: [], pushed: [] })
          }
          const days = query.days ?? 7
          const scale = (value: number) => Math.round(value * days * (1 + record.cast.n * 0.15))
          const followedShare = 0.3 + record.cast.n * 0.06
          const total = scale(posts.length * 6)
          const promoted = Math.round(total * 0.06)
          const followed = Math.round(total * followedShare)
          const authors = new Map<string, { person: NonNullable<PostRecord["card"]["author"]>; posts: number }>()
          for (const { card } of posts) {
            if (card.author === null) continue
            const entry = authors.get(card.author.id) ?? { person: card.author, posts: 0 }
            entry.posts++
            authors.set(card.author.id, entry)
          }
          return new FeedMix({
            posts: total,
            followed,
            recommended: total - followed - promoted,
            promoted,
            topics: pillarsOf(preview.world, record.account.id).map((topic, index) => ({
              topic,
              posts: Math.round(total * [0.34, 0.21, 0.12][index]!)
            })),
            pushed: [...authors.values()]
              .map((entry) => ({ person: entry.person, posts: scale(entry.posts * 2 + 1) }))
              .sort((a, b) => b.posts - a.posts)
              .slice(0, 6)
          })
        }),
      trends: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          if (record.lastCaptureAt === null) return []
          const { now } = preview.world
          const days = query.days ?? 1
          // A wider window has seen each trend on more days: the same shape, spread back.
          const stretch = Math.max(1, days)
          return TRENDS[record.cast.topic].map((trend, index) =>
            new TrendSeen({
              name: trend.name,
              context: trend.context,
              promoted: trend.promoted === true,
              firstSeenAt: DateTime.makeUnsafe(now - trend.from * stretch * HOUR),
              lastSeenAt: DateTime.makeUnsafe(now - trend.to * HOUR),
              bestPosition: trend.promoted === true ? 1 : index + 1,
              times: Math.round((trend.from - trend.to) * 1.5 * stretch) + 1
            })
          )
        }),
      recommendations: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          if (record.lastCaptureAt === null) return []
          const { now } = preview.world
          return peopleOn(record.cast.topic).map((index, position) =>
            new Recommended({
              person: personProfile(index, now),
              times: 9 - Math.min(position, 7),
              lastAt: DateTime.makeUnsafe(now - (position + 1) * 3 * HOUR),
              follows: position % 3 === 1
            })
          )
        }),
      niche: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const latest = ownPosts(preview.world, query.account)
            .filter(({ card }) => card.post.replyTo === null)
            .slice(0, 15)
          return new NicheScore({
            pillars: pillarsOf(preview.world, record.account.id),
            ...nicheOf(latest.map((post) => post.onTopic)),
            latest: latest.map((post) => ({ card: post.card, onTopic: post.onTopic }))
          })
        })
    })
  })
)
