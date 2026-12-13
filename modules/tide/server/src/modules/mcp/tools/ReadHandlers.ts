import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { PostResult } from "@envoyos/tide-domain/results/Results"
import { OpenStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { ToolCaller } from "@envoyos/tide-domain/tools/Caller"
import {
  MentionsSince,
  PeopleGet,
  PeopleSearch,
  PeopleWaiting,
  PostsGet,
  type PostSource,
  PostsSince,
  ResultsTool,
  TrendsList
} from "@envoyos/tide-domain/tools/ReadTools"
import { shortMemory, shortPerson, shortPost } from "@envoyos/tide-domain/tools/Shapes"
import type { Surface } from "@envoyos/tide-domain/x/Surface"
import { and, eq, inArray } from "drizzle-orm"
import * as Toolkit from "effect/ai/Toolkit"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Database } from "../../../platform/db/Database.ts"
import { Accounts } from "../../accounts/Accounts.ts"
import { Feeds } from "../../feeds/Feeds.ts"
import { HealthDaily } from "../../health/HealthDaily.ts"
import { Library } from "../../library/Library.ts"
import { Memory } from "../../memory/Memory.ts"
import { Mentions } from "../../mentions/Mentions.ts"
import { Directory } from "../../people/Directory.ts"
import { PeopleLists } from "../../people/PeopleLists.ts"
import { PeopleStats } from "../../people/PeopleStats.ts"
import { Results } from "../../results/Results.ts"
import { WhatWorks } from "../../results/WhatWorks.ts"
import { UserSettings } from "../../settings/UserSettings.ts"
import { Suggestions } from "../../suggestions/Suggestions.ts"
import { replyWindows } from "../../windows/tables.ts"
import { References } from "../References.ts"

/**
 * Every read of what X showed the accounts.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ReadToolkit = Toolkit.make(
  PostsSince.addDependency(ToolCaller),
  PostsGet.addDependency(ToolCaller),
  PeopleGet.addDependency(ToolCaller),
  PeopleSearch.addDependency(ToolCaller),
  PeopleWaiting.addDependency(ToolCaller),
  MentionsSince.addDependency(ToolCaller),
  TrendsList.addDependency(ToolCaller),
  ResultsTool.addDependency(ToolCaller)
)

const SURFACES: Readonly<Record<Exclude<PostSource, "own">, Surface>> = {
  home: "forYou",
  following: "following",
  search: "search",
  lists: "list",
  profile: "profile",
  bookmarks: "bookmarks"
}

/** Interactions `tide_people_get` lists. */
const RECENT = 20

/** Best times `tide_results` lists. */
const BEST_TIMES = 10

/** Days of health `tide_results` lists. */
const HEALTH_DAYS = 14

const page = <A, B>(items: ReadonlyArray<A>, nextPageToken: string | null, short: (item: A) => B) => ({
  items: items.map(short),
  nextPageToken
})

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ReadHandlers = ReadToolkit.toLayer(Effect.gen(function*() {
  const references = yield* References
  const db = yield* Database
  const accounts = yield* Accounts
  const library = yield* Library
  const results = yield* Results
  const directory = yield* Directory
  const lists = yield* PeopleLists
  const mentionReads = yield* Mentions
  const stats = yield* PeopleStats
  const feeds = yield* Feeds
  const works = yield* WhatWorks
  const health = yield* HealthDaily
  const settings = yield* UserSettings
  const memory = yield* Memory
  const suggestions = yield* Suggestions

  // The account's open suggestions answering any of these posts, by post.
  const openFor = Effect.fnUntraced(function*(userId: UserId, account: AccountId, posts: ReadonlyArray<string>) {
    if (posts.length === 0) return new Map<string, string>()
    const open = yield* suggestions.list(userId, {
      account,
      targets: posts,
      statuses: OpenStatus.literals,
      pageSize: 100
    }).pipe(Effect.orDie)
    return new Map(open.items.flatMap((each) => each.targetPostId === null ? [] : [[each.targetPostId, each.id]]))
  })

  // The posts among these a reply window pinged the account about.
  const windowsOn = Effect.fnUntraced(function*(userId: UserId, account: AccountId, posts: ReadonlyArray<string>) {
    if (posts.length === 0) return new Set<string>()
    const rows = yield* db.select({ postId: replyWindows.postId }).from(replyWindows).where(and(
      eq(replyWindows.userId, userId as `user_${string}`),
      eq(replyWindows.accountId, account as `account_${string}`),
      eq(replyWindows.decision, "ping"),
      inArray(replyWindows.postId, [...posts])
    )).pipe(Effect.orDie)
    return new Set(rows.map((row) => row.postId))
  })

  // What memory says about something, short, its accounts by handle.
  const memoryOf = Effect.fnUntraced(function*(
    userId: UserId,
    about: { readonly scope: "person"; readonly person: XUserId } | { readonly scope: "post"; readonly post: XPostId }
  ) {
    const found = yield* memory.list(userId, {
      scope: about.scope,
      ...(about.scope === "person" ? { person: about.person } : { post: about.post }),
      statuses: ["active", "proposed"]
    }).pipe(Effect.orDie)
    const handles = new Map((yield* accounts.list(userId)).map((each) => [each.id as string, each.handle]))
    return found.items.map((entry) => shortMemory(entry, handles.get(entry.accountId ?? "") ?? null))
  })

  return ReadToolkit.of({
    tide_posts_since: Effect.fnUntraced(function*({ account, since, source, author, q, sort, detail, ...paging }) {
      const { userId } = yield* ToolCaller
      const { id } = yield* references.account(userId, account)
      const now = yield* DateTime.now

      const found: { readonly cards: ReadonlyArray<{ card: PostCard; source: string }>; next: string | null } =
        sort === "growing"
          ? {
            // The fastest growing first, one page of them.
            cards: (yield* library.trending(userId, { account: id })).slice(0, paging.pageSize).map(({ card }) => ({
              card,
              source: "growing"
            })),
            next: null
          }
          : source === "own"
          ? yield* Effect.map(
            results.posts(userId, { account: id, since, ...paging }),
            (own) => ({ cards: own.items.map(({ card }) => ({ card, source: "own" })), next: own.nextPageToken })
          )
          : q !== undefined || author !== undefined
          ? yield* Effect.map(
            library.search(userId, {
              account: id,
              q,
              author: author?.replace(/^@/, ""),
              from: since,
              surface: source === undefined ? undefined : SURFACES[source],
              ...paging
            }),
            (hits) => ({
              cards: hits.items.map((card) => ({ card, source: source ?? "search" })),
              next: hits.nextPageToken
            })
          )
          : yield* Effect.map(
            library.feed(userId, {
              account: id,
              since,
              surface: source === undefined ? undefined : SURFACES[source],
              ...paging
            }),
            (feed) => ({
              cards: feed.items.map((entry) => ({ card: entry.card, source: entry.surface })),
              next: feed.nextPageToken
            })
          )

      if (detail === "full") return page(found.cards, found.next, ({ card }) => card)
      const open = yield* openFor(userId, id, found.cards.map(({ card }) => card.post.id))
      const windows = yield* windowsOn(userId, id, found.cards.map(({ card }) => card.post.id))
      return page(found.cards, found.next, ({ card, source }) => ({
        post: shortPost(card),
        source,
        ageMinutes: Math.floor(Duration.toMinutes(DateTime.distance(card.post.createdAt, now))),
        suggestion: open.get(card.post.id) ?? null,
        window: windows.has(card.post.id)
      }))
    }),
    tide_posts_get: Effect.fnUntraced(function*({ posts, thread }) {
      const { userId } = yield* ToolCaller
      return yield* Effect.forEach(posts, (id) =>
        Effect.gen(function*() {
          return {
            post: yield* library.get(userId, id),
            thread: thread === true ? yield* library.thread(userId, id) : null,
            // Only the accounts' own posts have a story.
            story: yield* results.post(userId, id).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null))),
            memory: yield* memoryOf(userId, { scope: "post", post: id })
          }
        }))
    }),
    tide_people_get: Effect.fnUntraced(function*({ person, account }) {
      const { userId } = yield* ToolCaller
      const profile = yield* references.person(userId, person)
      const detail = yield* directory.get(userId, profile.handle)
      const of = account === undefined
        ? yield* accounts.list(userId)
        : [yield* references.account(userId, account)]
      const histories = yield* Effect.forEach(
        of,
        (each) => directory.history(userId, profile.handle, { account: each.id, pageSize: RECENT }).pipe(Effect.orDie)
      )
      const recent = histories.flatMap((history) => history.items)
        .sort((a, b) => b.at.epochMilliseconds - a.at.epochMilliseconds)
        .slice(0, RECENT)
      return { person: detail, memory: yield* memoryOf(userId, { scope: "person", person: profile.id }), recent }
    }),
    tide_people_search: Effect.fnUntraced(function*({ q, list, account, circle, detail, ...paging }) {
      const { userId } = yield* ToolCaller
      const found = list !== undefined
        ? yield* Effect.gen(function*() {
          if (account === undefined) return yield* new InvalidRequest({ field: "account", problem: "missing" })
          const { id } = yield* references.account(userId, account)
          const listed = yield* lists.list(userId, list, { account: id, ...paging })
          return { people: listed.items.map((each) => each.profile), next: listed.nextPageToken }
        })
        : circle !== undefined
        ? yield* Effect.gen(function*() {
          const entries = yield* memory.list(userId, {
            scope: "person",
            field: "circle",
            statuses: ["active"],
            pageSize: 100
          })
          const inCircle = entries.items.filter((entry) =>
            entry.data?._tag === "circle" && entry.data.name.toLowerCase() === circle.toLowerCase()
          ).flatMap((entry) => entry.xUserId === null ? [] : [entry.xUserId])
          return { people: [...(yield* references.profiles(userId, inCircle)).values()], next: null }
        })
        : q !== undefined
        ? yield* Effect.map(
          directory.search(userId, { q, ...paging }),
          (hits) => ({ people: hits.items, next: hits.nextPageToken })
        )
        : yield* new InvalidRequest({ field: "q", problem: "missing" })
      return detail === "full" ? page(found.people, found.next, (person) => person) : page(
        found.people,
        found.next,
        shortPerson
      )
    }),
    tide_people_waiting: Effect.fnUntraced(function*({ account, ...paging }) {
      const { userId } = yield* ToolCaller
      const { id, xUserId } = yield* references.account(userId, account)
      const waiting = yield* stats.waiting(userId, { account: id, ...paging })
      return page(waiting.items, waiting.nextPageToken, (each) => ({
        person: shortPerson(each.person),
        post: shortPost(each.post),
        kind: each.post.post.replyTo?.userId === xUserId
          ? "replied"
          : each.post.post.quoteOf === null
          ? "mentioned"
          : "quoted",
        since: DateTime.formatIso(each.waitingSince),
        circle: each.standing.circle,
        stats: {
          theirReplies: each.stats.theirReplies30d,
          yourReplies: each.stats.yourReplies30d,
          theirLikes: each.stats.theirLikes30d
        },
        suggestion: each.suggestionId
      }))
    }),
    tide_mentions_since: Effect.fnUntraced(function*({ account, detail, ...query }) {
      const { userId } = yield* ToolCaller
      const { id } = yield* references.account(userId, account)
      const mentions = yield* mentionReads.mentions(userId, { account: id, ...query })
      if (detail === "full") return mentions
      const open = yield* openFor(userId, id, mentions.items.map((mention) => mention.card.post.id))
      const windows = yield* windowsOn(userId, id, mentions.items.map((mention) => mention.card.post.id))
      return page(mentions.items, mentions.nextPageToken, (mention) => ({
        post: shortPost(mention.card),
        kind: mention.kind,
        at: DateTime.formatIso(mention.at),
        answered: mention.answered,
        suggestion: open.get(mention.card.post.id) ?? null,
        window: windows.has(mention.card.post.id)
      }))
    }),
    tide_trends_list: Effect.fnUntraced(function*({ account, days }) {
      const { userId } = yield* ToolCaller
      const { id } = yield* references.account(userId, account)
      const mix = yield* feeds.mix(userId, { account: id, days })
      const { latest: _, ...niche } = yield* feeds.niche(userId, id)
      return {
        trends: yield* feeds.trends(userId, { account: id, days }),
        mix: { ...mix, pushed: mix.pushed.map(({ person, posts }) => ({ person: shortPerson(person), posts })) },
        niche
      }
    }),
    tide_results: Effect.fnUntraced(function*({ account, days, repurposable, today, view, ...paging }) {
      const { userId } = yield* ToolCaller
      const handles = new Map((yield* accounts.list(userId)).map((each) => [each.id as string, each.handle]))
      const short = (result: PostResult, accountId: string) => ({
        post: shortPost(result.card),
        account: handles.get(accountId) ?? "",
        latest: result.latest,
        after24h: result.after24h,
        after72h: result.after72h
      })

      // Every account's posts today, so the cycle sees who posted what.
      if (view === "posts" && today === true && account === undefined) {
        const { timeZone } = yield* settings.get(userId)
        const start = DateTime.toUtc(
          DateTime.startOf(DateTime.makeZonedUnsafe(yield* DateTime.now, { timeZone }), "day")
        )
        const all = yield* Effect.forEach(
          [...handles.keys()],
          (id) =>
            results.posts(userId, { account: id as AccountId, since: start, pageSize: 50 }).pipe(
              Effect.map((own) => own.items.map((result) => short(result, id)))
            )
        )
        return { items: all.flat(), nextPageToken: null }
      }
      if (account === undefined) return yield* new InvalidRequest({ field: "account", problem: "missing" })
      const { id } = yield* references.account(userId, account)
      const window = days === undefined || days <= 28 ? 28 : 90

      switch (view) {
        case "posts": {
          if (repurposable === true) {
            const found = yield* works.repurposable(userId, { account: id })
            return {
              items: found.slice(0, paging.pageSize ?? 10).map(({ card, relativeImpressions }) => ({
                ...short(new PostResult({ card, latest: null, after24h: null, after72h: null }), id),
                relativeImpressions: Math.round(relativeImpressions * 100) / 100
              })),
              nextPageToken: null
            }
          }
          const since = today === true
            ? DateTime.toUtc(DateTime.startOf(
              DateTime.makeZonedUnsafe(yield* DateTime.now, { timeZone: (yield* settings.get(userId)).timeZone }),
              "day"
            ))
            : days === undefined
            ? undefined
            : DateTime.subtractDuration(yield* DateTime.now, Duration.days(days))
          const own = yield* results.posts(userId, { account: id, since, ...paging })
          return page(own.items, own.nextPageToken, (result) => short(result, id))
        }
        case "byTag":
          return yield* works.byTag(userId, { account: id, days: window })
        case "sources":
          return yield* works.sources(userId, { account: id, days: window })
        case "bestTimes": {
          const grid = yield* works.bestTimes(userId, { account: id })
          return {
            basis: grid.basis,
            timeZone: grid.timeZone,
            best: grid.cells.filter((cell) => cell.activity > 0)
              .toSorted((a, b) => b.activity - a.activity)
              .slice(0, BEST_TIMES)
          }
        }
        case "growth":
          return yield* results.growth(userId, { account: id, days })
        case "health": {
          const healthDays = yield* health.list(userId, { account: id, days: HEALTH_DAYS })
          const latest = healthDays[0]
          return { days: healthDays, open: latest?.flags ?? [], explanation: latest?.explanation ?? null }
        }
      }
    })
  })
}))
