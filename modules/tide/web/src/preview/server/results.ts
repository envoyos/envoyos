// The mock API's results group: how each account's own posts did. Posts with their checkpoints and the people who
// engaged, patterns against the median, the audience by hour and who they are, and follower growth that jumps on the
// days the best posts went out.
import { TideApi } from "@envoyos/tide-domain/Api"
import { AccountProgress, progressOf } from "@envoyos/tide-domain/cadence/Cadence"
import { InvalidRequest, NotFound } from "@envoyos/tide-domain/Errors"
import { HealthToday } from "@envoyos/tide-domain/health/Health"
import { briefOf } from "@envoyos/tide-domain/memory/Memory"
import { bestTimesGridOf, bestTimesOf } from "@envoyos/tide-domain/results/BestTimes"
import { ByTag, byTagOf } from "@envoyos/tide-domain/results/ByTag"
import { median } from "@envoyos/tide-domain/results/Median"
import { patternsOf, type PostOutcome } from "@envoyos/tide-domain/results/Patterns"
import { Audience, Growth, Patterns, PostResult, PostStory } from "@envoyos/tide-domain/results/Results"
import { sourceStatsOf } from "@envoyos/tide-domain/suggestions/SourceStats"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { setTags } from "../world/growthActions.ts"
import { dayOn } from "../world/health.ts"
import { PEOPLE, peopleOn, personProfile } from "../world/people.ts"
import { pointAfter, type PostRecord } from "../world/posts.ts"
import type { AccountRecord } from "../world/World.ts"
import { heatmapOf, ownPosts, pageOf, pillarsOf, requireAccount } from "./lookups.ts"
import { Preview } from "./Preview.ts"

const HOUR = 3_600_000
const DAY = 24 * HOUR
const ENGAGEMENTS = ["like", "repost", "reply", "like", "bookmark", "quote", "like", "follow"] as const

// A moment's day on the person's clock, as `YYYY-MM-DD`.
const dayOf = (at: number, timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at)

const engagementsOf = (post: PostRecord) => {
  const { likes, replies, reposts, quotes, bookmarks } = post.card.post.counts
  return post.analytics.at(-1)?.metrics["Engagements"] ?? (likes + replies + reposts + quotes + bookmarks)
}

const followsOf = (record: PostRecord) => record.analytics.at(-1)?.metrics["Follows"] ?? 0

const outcomeOf = (record: PostRecord, pillars: ReadonlyArray<string>, timeZone: string): PostOutcome => {
  const { post } = record.card
  const parts = DateTime.toParts(DateTime.makeZonedUnsafe(post.createdAt, { timeZone }))
  const latest = record.analytics.at(-1)
  const media = post.media[0]?.kind
  return {
    format: media === undefined ? (post.card === null ? "text" : "link") : media === "photo" ? "image" : "video",
    // An on-topic post is about one of the pillars, taken in turn; an off-topic one about none.
    topics: record.onTopic && pillars.length > 0 ? [pillars[Number(post.id.slice(-1)) % pillars.length]!] : [],
    length: Array.from(post.text).length,
    hour: parts.hour,
    weekday: parts.weekDay,
    hasLink: post.card !== null || post.entities.urls.length > 0,
    isReply: post.replyTo !== null,
    impressions: latest?.impressions ?? 0,
    engagements: latest?.metrics["Engagements"] ?? 0
  }
}

/** Who engaged with a post: more people the further it reached, from the account's topic first. */
const engagersOf = (record: PostRecord, topic: AccountRecord["cast"]["topic"], now: number) => {
  const reach = record.analytics.at(-1)?.impressions ?? 0
  const count = Math.min(8, 2 + Math.floor(reach / 2_500))
  const order = [
    ...peopleOn(topic),
    ...PEOPLE.map((_, index) => index).filter((index) => PEOPLE[index]!.topic !== topic)
  ]
  const posted = record.card.post.createdAt.epochMilliseconds
  const age = Math.max(HOUR, now - posted)
  const seed = Number(record.card.post.id.slice(-2))
  return Array.from({ length: count }, (_, index) => ({
    person: personProfile(order[(index + seed) % order.length]!, now),
    kind: ENGAGEMENTS[(index + seed) % ENGAGEMENTS.length]!,
    at: DateTime.makeUnsafe(posted + Math.min(age, (index + 1) ** 2 * 0.4 * HOUR))
  }))
}

/**
 * The account's followers each day over `days` (no further back than the account in tide): a steady gain with a
 * jump the day each of its best posts went out, ending at its count now.
 */
const followersOf = (record: AccountRecord, posts: ReadonlyArray<PostRecord>, days: number, now: number) => {
  const current = record.followers ?? 0
  const length = Math.max(2, Math.min(days, record.cast.ageDays))
  const base = record.cast.weekGain / 7
  const jumps = new Map<number, number>()
  for (const post of posts) {
    const daysAgo = Math.floor((now - post.card.post.createdAt.epochMilliseconds) / DAY)
    jumps.set(daysAgo, (jumps.get(daysAgo) ?? 0) + followsOf(post) * 6)
  }
  // Walk back from today: each day's count is the next day's less what the next day gained.
  const counts = [current]
  for (let daysAgo = 0; daysAgo < length - 1; daysAgo++) {
    const wobble = Math.round(Math.sin(daysAgo * 1.7 + record.cast.n) * Math.max(2, Math.abs(base) * 0.6))
    const gained = Math.round(base + wobble + (jumps.get(daysAgo) ?? 0))
    counts.push(Math.max(0, counts.at(-1)! - gained))
  }
  return counts.toReversed().map((followers, index) => ({
    day: DateTime.makeUnsafe(now - (length - 1 - index) * DAY),
    followers
  }))
}

const COUNTRIES = ["United States", "United Kingdom", "India", "Germany", "Canada", "Brazil", "Nigeria"]

/** Who the account's audience is, scaled to its followers; nothing before its analytics were captured. */
const breakdownOf = (record: AccountRecord) => {
  if (record.analyticsAt === null) return []
  const scale = (record.followers ?? 0) / 10
  const shift = record.cast.n
  const rows = (dimension: string, values: ReadonlyArray<readonly [string, number]>) =>
    values.map(([value, share]) => ({ dimension, value, count: Math.round(scale * share) }))
  return [
    ...rows(
      "country",
      COUNTRIES.map((country, index) => [country, [38, 14, 12, 9, 7, 5, 4][(index + shift - 1) % 7]!] as const)
    ),
    ...rows("age", [["18 to 24", 16], ["25 to 34", 41], ["35 to 44", 27], ["45 to 54", 11], ["55 and over", 5]]),
    ...rows("gender", [["male", 61], ["female", 36], ["unknown", 3]]),
    ...rows("network", [["followers", 34 + shift * 4], ["nonFollowers", 66 - shift * 4]]),
    ...rows("app", [["iPhone", 46], ["Web", 33], ["Android", 21]])
  ]
}

export const ResultsHandlers = HttpApiBuilder.group(
  TideApi,
  "results",
  Effect.fn(function*(handlers) {
    const preview = yield* Preview

    return handlers.handleAll({
      posts: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          if (record.account.verifiedAt === null) return pageOf([], query)
          const items = ownPosts(preview.world, query.account)
            .filter((post) =>
              query.since === undefined || post.card.post.createdAt.epochMilliseconds >= query.since.epochMilliseconds
            )
            .map((post) => {
              const posted = post.card.post.createdAt.epochMilliseconds
              return new PostResult({
                card: post.card,
                latest: post.analytics.at(-1) ?? null,
                after24h: pointAfter(post.analytics, posted, 24),
                after72h: pointAfter(post.analytics, posted, 72)
              })
            })
          return pageOf(items, query)
        }),
      post: ({ params }) =>
        Effect.gen(function*() {
          const post = preview.world.posts.get(params.id)
          const owner = preview.world.accounts.find((each) => each.account.id === post?.own)
          if (post === undefined || owner === undefined) {
            return yield* new NotFound({ resource: "post", id: params.id })
          }
          return new PostStory({
            card: post.card,
            analytics: post.analytics,
            metrics: post.metrics,
            engagers: engagersOf(post, owner.cast.topic, preview.world.now),
            tags: preview.world.growth.tags.get(params.id) ?? null
          })
        }),
      patterns: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const from = preview.world.now - (query.days ?? 90) * DAY
          const posts = record.account.verifiedAt === null ? [] : ownPosts(preview.world, query.account)
            .filter((post) => post.card.post.createdAt.epochMilliseconds >= from)
          const patterns = patternsOf(
            posts.map((post) =>
              outcomeOf(post, pillarsOf(preview.world, record.account.id), preview.world.settings.timeZone)
            )
          )
          return new Patterns({ overall: patterns.overall, groups: patterns.groups })
        }),
      audience: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const heatmap = heatmapOf(record)
          return new Audience({
            timeZone: preview.world.settings.timeZone,
            heatmap,
            bestTimes: bestTimesOf(heatmap, { count: 3, gapHours: 3 }),
            breakdown: breakdownOf(record)
          })
        }),
      growth: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          if (record.followers === null) return new Growth({ followers: [], markers: [] })
          const { now } = preview.world
          const days = query.days ?? 90
          const posts = ownPosts(preview.world, query.account)
            .filter((post) => post.card.post.createdAt.epochMilliseconds >= now - days * DAY)
          const best = posts.toSorted((a, b) => followsOf(b) - followsOf(a)).slice(0, 5)
          return new Growth({
            followers: followersOf(record, best, days, now),
            markers: best.map((post) => ({
              card: post.card,
              follows: followsOf(post),
              impressions: post.analytics.at(-1)?.impressions ?? 0
            }))
          })
        }),
      byTag: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const from = preview.world.now - Number(query.days ?? "28") * DAY
          const posts = record.account.verifiedAt === null ? [] : ownPosts(preview.world, query.account)
            .filter((post) => post.card.post.createdAt.epochMilliseconds >= from)
          return new ByTag(byTagOf(posts.map((post) => ({
            postId: post.card.post.id,
            kind: post.card.post.replyTo === null ? "original" : "reply",
            tags: preview.world.growth.tags.get(post.card.post.id) ?? null,
            repurposed: false,
            impressions: post.analytics.at(-1)?.impressions ?? post.card.post.counts.views ?? 0,
            engagements: engagementsOf(post),
            follows: followsOf(post)
          }))))
        }),
      sources: ({ query }) =>
        Effect.gen(function*() {
          if (query.account !== undefined) yield* requireAccount(preview.world, query.account)
          return sourceStatsOf(
            preview.world.suggestions.flatMap(({ suggestion }) =>
              query.account === undefined || suggestion.accountId === query.account
                ? [{
                  kind: suggestion.kind,
                  origin: suggestion.origin,
                  status: suggestion.status,
                  relative: suggestion.outcome?.relative?.impressions ?? null
                }]
                : []
            )
          )
        }),
      tags: ({ params, payload }) =>
        Effect.gen(function*() {
          const post = preview.world.posts.get(params.id)
          if (post?.own === undefined || post.own === null) {
            return yield* new NotFound({ resource: "post", id: params.id })
          }
          // As the server: what isn't given keeps the post's tags, and a post with none needs all four.
          const stored = preview.world.growth.tags.get(params.id)
          const hook = payload.hook ?? stored?.hook
          const format = payload.format ?? stored?.format
          const topics = payload.topics ?? stored?.topics
          const length = payload.length ?? stored?.length
          if (hook === undefined || format === undefined || topics === undefined || length === undefined) {
            return yield* new InvalidRequest({ field: "tags", problem: "missing" })
          }
          preview.act(setTags(params.id, JSON.stringify({ hook, format, topics, length, taggedAt: Date.now() })))
          const tags = preview.world.growth.tags.get(params.id)!
          return tags
        }),
      progress: ({ query }) =>
        Effect.gen(function*() {
          const accounts = query.account === undefined
            ? preview.world.accounts
            : [yield* requireAccount(preview.world, query.account)]
          const { world } = preview
          const today = dayOf(Date.now(), world.settings.timeZone)
          return accounts.map((record) => {
            const id = record.account.id
            const brief = briefOf(
              world.memory.map(({ entry }) => entry).filter((entry) =>
                entry.status === "active" && entry.accountId === id
              )
            ).cadence
            const cadence = brief === null ? world.growth.cadence.get(id) ?? null : {
              posts: brief.posts,
              replies: brief.replies,
              threads: brief.threads,
              long: brief.long
            }
            if (cadence === null) return new AccountProgress({ accountId: id, cadence: null, progress: null })
            const todays = ownPosts(world, id).filter((post) =>
              dayOf(post.card.post.createdAt.epochMilliseconds, world.settings.timeZone) === today
            )
            return new AccountProgress({
              accountId: id,
              cadence,
              progress: progressOf(cadence, {
                posts: todays.filter((post) => post.card.post.replyTo === null).length,
                replies: todays.filter((post) => post.card.post.replyTo !== null).length,
                threadsThisWeek: 0,
                longThisMonth: 0
              })
            })
          })
        }),
      health: ({ query }) =>
        Effect.gen(function*() {
          yield* requireAccount(preview.world, query.account)
          return (preview.world.growth.health.get(query.account) ?? []).slice(0, query.days ?? 28)
        }),
      healthToday: () =>
        Effect.sync(() => {
          const today = dayOn(Date.now(), preview.world.settings.timeZone)
          return [...preview.world.growth.health.values()].flatMap((days) =>
            days[0] === undefined || days[0].day !== today ?
              [] :
              [
                new HealthToday({
                  accountId: days[0].accountId,
                  day: days[0].day,
                  flags: days[0].flags,
                  explanation: days[0].explanation
                })
              ]
          )
        }),
      bestTimes: ({ query }) =>
        Effect.gen(function*() {
          const record = yield* requireAccount(preview.world, query.account)
          const { timeZone } = preview.world.settings
          const posts = record.account.verifiedAt === null ? [] : ownPosts(preview.world, query.account)
            .filter((post) => post.card.post.createdAt.epochMilliseconds >= preview.world.now - 90 * DAY)
          const reach = (post: PostRecord) => post.analytics.at(-1)?.impressions ?? post.card.post.counts.views ?? 0
          const usual = median(posts.map(reach)) ?? 0
          return bestTimesGridOf({
            posts: posts.map((post) => {
              const parts = DateTime.toParts(DateTime.makeZonedUnsafe(post.card.post.createdAt, { timeZone }))
              return {
                weekday: parts.weekDay,
                hour: parts.hour,
                relativeImpressions: usual === 0 ? 0 : reach(post) / usual
              }
            }),
            audience: heatmapOf(record),
            timeZone
          })
        })
    })
  })
)
