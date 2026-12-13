import { BriefFacts, type BriefSection } from "@envoyos/tide-domain/brief/Brief"
import type { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, SuggestionId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { boundsOf, dayOf } from "@envoyos/tide-domain/plan/Plan"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, asc, count, eq, gte, inArray, lt } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { ActivityLog } from "../activity/ActivityLog.ts"
import { Cycles } from "../cycles/Cycles.ts"
import { Feeds } from "../feeds/Feeds.ts"
import { Library } from "../library/Library.ts"
import { Mentions } from "../mentions/Mentions.ts"
import { PeopleLists } from "../people/PeopleLists.ts"
import { PeopleStats } from "../people/PeopleStats.ts"
import { Results } from "../results/Results.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestions } from "../suggestions/tables.ts"
import { morningBriefs } from "./tables.ts"

/** Each section shows at most this many items. */
const ITEMS = 5

const snippet = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim()
  return line.length > 120 ? `${line.slice(0, 119)}…` : line
}

const by = (card: PostCard) => card.author === null ? "Someone" : `@${card.author.handle}`

/**
 * The facts of an account's morning brief, from the read models: what was read, what grew fast among what X showed,
 * new followers and people waiting for an answer, results, trends, suggestions waiting (proposed or kept) and the day's
 * plan (scheduled for that day), each section left out when it has nothing to say; and the agent's last finished
 * cycle, whose summary leads the morning message. `text` is the day's brief in words, once `MorningBriefText` wrote it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class MorningBrief extends Context.Service<MorningBrief, {
  /** The account's day from what tide knows, today in the user's time zone by default. */
  readonly facts: (
    userId: UserId,
    account: AccountId,
    day?: string | undefined
  ) => Effect.Effect<BriefFacts, NotFound>
}>()("@envoyos/tide-server/MorningBrief") {
  static readonly layer = Layer.effect(
    MorningBrief,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const settings = yield* UserSettings
      const activity = yield* ActivityLog
      const library = yield* Library
      const lists = yield* PeopleLists
      const stats = yield* PeopleStats
      const mentions = yield* Mentions
      const results = yield* Results
      const feeds = yield* Feeds
      const cycles = yield* Cycles

      const facts = Effect.fn("MorningBrief.facts")(
        function*(userId: UserId, account: AccountId, day?: string | undefined) {
          yield* accounts.get(userId, account)
          const { timeZone } = yield* settings.get(userId)
          const date = day ?? dayOf((yield* DateTime.now).epochMilliseconds, timeZone)
          const bounds = boundsOf(date, timeZone)
          const since = DateTime.makeUnsafe(bounds.start - 86_400_000)

          // The sections read independent models: together, the brief takes as long as the slowest.
          const {
            followers,
            growing,
            last,
            mentioned,
            own,
            planned,
            read,
            recent,
            trends,
            waiting,
            waitingPeople,
            written
          } = yield* Effect.all(
            {
              read: activity.reading(userId, { account, since, pageSize: ITEMS }).pipe(Effect.orDie),
              growing: library.trending(userId, { account, days: 1 }),
              followers: lists.list(userId, "newFollowers", { account, pageSize: ITEMS }).pipe(Effect.orDie),
              waitingPeople: stats.waiting(userId, { account, pageSize: 3 }).pipe(Effect.orDie),
              mentioned: mentions.mentions(userId, { account, unanswered: true, pageSize: 3 }).pipe(Effect.orDie),
              own: results.posts(userId, { account, since, pageSize: ITEMS }).pipe(Effect.orDie),
              trends: feeds.trends(userId, { account, days: 1 }),
              waiting: db.select({ n: count() }).from(suggestions).where(and(
                eq(suggestions.userId, userId as `user_${string}`),
                eq(suggestions.accountId, account as `account_${string}`),
                inArray(suggestions.status, ["proposed", "kept"])
              )).pipe(Effect.map(([row]) => row?.n ?? 0), Effect.orDie),
              planned: db.select({
                id: suggestions.id,
                draft: suggestions.draft,
                yourDraft: suggestions.yourDraft,
                at: suggestions.scheduledAt
              }).from(suggestions).where(and(
                eq(suggestions.userId, userId as `user_${string}`),
                eq(suggestions.accountId, account as `account_${string}`),
                eq(suggestions.status, "scheduled"),
                gte(suggestions.scheduledAt, DateTime.makeUnsafe(bounds.start)),
                lt(suggestions.scheduledAt, DateTime.makeUnsafe(bounds.end))
              )).orderBy(asc(suggestions.scheduledAt)).pipe(Effect.orDie),
              last: cycles.lastFinished(userId),
              recent: cycles.list(userId, 20),
              written: db.select({ text: morningBriefs.text }).from(morningBriefs).where(and(
                eq(morningBriefs.userId, userId as `user_${string}`),
                eq(morningBriefs.day, date)
              )).pipe(Effect.map(([row]) => row?.text ?? null), Effect.orDie)
            },
            { concurrency: "unbounded" }
          )

          const weekAgo = DateTime.makeUnsafe(bounds.start - 7 * 86_400_000)
          const weekly = recent.find((cycle) =>
            cycle.trigger === "weekly" && cycle.status === "finished" && cycle.finishedAt !== null &&
            DateTime.isGreaterThanOrEqualTo(cycle.finishedAt, weekAgo)
          )

          const sections: Array<BriefSection> = [
            {
              kind: "read",
              title: "What you read",
              items: read.items.map((post) => ({
                text: `${by(post.card)}: ${snippet(post.card.post.text)} (${Math.round(post.dwellMs / 1000)} s)`,
                postId: post.card.post.id
              }))
            },
            {
              kind: "missed",
              title: "Growing fast in your feeds",
              items: growing.slice(0, ITEMS).map((post) => ({
                text: `${by(post.card)}: ${snippet(post.card.post.text)}`,
                postId: post.card.post.id
              }))
            },
            {
              kind: "people",
              title: "People to look at",
              items: [
                ...waitingPeople.items.map((waiting) => ({
                  text: `@${waiting.person.handle} is waiting for an answer: ${snippet(waiting.post.post.text)}`,
                  postId: waiting.post.post.id as XPostId,
                  xUserId: waiting.person.id as XUserId
                })),
                ...followers.items.map((person) => ({
                  text: `@${person.profile.handle} followed you (${
                    person.profile.followers.toLocaleString("en")
                  } followers)`,
                  xUserId: person.profile.id as XUserId
                })),
                ...mentioned.items.map((mention) => ({
                  text: `${by(mention.card)} ${
                    mention.kind === "replied" ? "replied" : mention.kind === "quoted" ? "quoted you" : "mentioned you"
                  }: ${snippet(mention.card.post.text)}`,
                  postId: mention.card.post.id as XPostId
                }))
              ]
            },
            {
              kind: "results",
              title: "Your posts",
              items: own.items.map((result) => ({
                text: result.latest === null
                  ? `${snippet(result.card.post.text)}: no analytics yet`
                  : `${snippet(result.card.post.text)}: ${result.latest.impressions.toLocaleString("en")} impressions`,
                postId: result.card.post.id
              }))
            },
            {
              kind: "trends",
              title: "Trends",
              items: trends.slice(0, ITEMS).map((trend) => ({
                text: trend.context === null ? trend.name : `${trend.name}, ${trend.context}`
              }))
            },
            {
              kind: "waiting",
              title: "Waiting for you",
              items: waiting === 0 ? [] : [{ text: `${waiting} suggestions to review` }]
            },
            {
              kind: "plan",
              title: "Today's plan",
              items: planned.map((row) => ({
                text: `${
                  row.at === null
                    ? ""
                    : DateTime.formatIsoZoned(DateTime.makeZonedUnsafe(row.at, { timeZone })).slice(11, 16)
                } ${snippet(textOf(effectiveDraft(row)))}`.trim(),
                suggestionId: row.id as SuggestionId
              }))
            }
          ]

          return new BriefFacts({
            accountId: account,
            day: date,
            sections: sections.filter((section) => section.items.length > 0),
            lastCycle: last?.finishedAt == null || last.summary === null
              ? null
              : { id: last.id, finishedAt: last.finishedAt, summary: last.summary },
            weekly: weekly?.finishedAt == null || weekly.summary === null
              ? null
              : { id: weekly.id, finishedAt: weekly.finishedAt, summary: weekly.summary },
            text: written
          })
        }
      )

      return MorningBrief.of({ facts })
    })
  )
}
