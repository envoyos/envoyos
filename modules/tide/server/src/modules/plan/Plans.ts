import type { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, SuggestionId, UserId } from "@envoyos/tide-domain/Ids"
import { dayOf, weekFrom, weekOf, WeekPlan, type WeekPost } from "@envoyos/tide-domain/plan/Plan"
import { nextSlots } from "@envoyos/tide-domain/plan/Timing"
import { textOf } from "@envoyos/tide-domain/suggestions/Draft"
import { isOriginal, type SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { effectiveDraft } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { and, eq, gte, lt, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { posts } from "../posts/tables.ts"
import { Results } from "../results/Results.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestions } from "../suggestions/tables.ts"

/** Timing looks this many days ahead. */
const TIMING_DAYS = 3

/**
 * An account's week in the user's time zone: its scheduled suggestions and the posts it made, each with the posting
 * limits it breaks, and the days with no post; and the next good hours to post.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Plans extends Context.Service<Plans, {
  /** The week holding `start` (a day; today by default), from its Monday. */
  readonly week: (userId: UserId, account: AccountId, start?: string | undefined) => Effect.Effect<WeekPlan, NotFound>
  /** The next `count` (3 by default) good hours to post a `kind` on the account, from its audience's activity. */
  readonly timing: (userId: UserId, query: {
    readonly account: AccountId
    readonly kind: SuggestionKind
    readonly count?: number | undefined
  }) => Effect.Effect<ReadonlyArray<{ readonly at: DateTime.Utc; readonly activity: number }>, NotFound>
}>()("@envoyos/tide-server/Plans") {
  static readonly layer = Layer.effect(
    Plans,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const results = yield* Results
      const settings = yield* UserSettings

      const week = Effect.fn("Plans.week")(function*(userId: UserId, accountId: AccountId, start?: string | undefined) {
        const account = yield* accounts.get(userId, accountId)
        const { quietHours, timeZone } = yield* settings.get(userId)
        const days = weekFrom(start ?? dayOf((yield* DateTime.now).epochMilliseconds, timeZone), timeZone)
        const from = DateTime.makeUnsafe(days[0]!.start)
        const to = DateTime.makeUnsafe(days[6]!.end)
        const owner = userId as `user_${string}`

        const scheduled = yield* db.select().from(suggestions).where(and(
          eq(suggestions.userId, owner),
          eq(suggestions.accountId, accountId as `account_${string}`),
          eq(suggestions.status, "scheduled"),
          gte(suggestions.scheduledAt, from),
          lt(suggestions.scheduledAt, to)
        )).pipe(Effect.orDie)
        const made = account.xUserId === null ? [] : yield* db.select({ post: posts.post }).from(posts).where(and(
          eq(posts.userId, owner),
          eq(posts.authorXUserId, account.xUserId),
          gte(posts.createdAt, from),
          lt(posts.createdAt, to)
        )).pipe(Effect.orDie)

        const planned: Array<WeekPost> = [
          ...scheduled.map((row) => ({
            suggestionId: row.id,
            kind: row.kind,
            text: textOf(effectiveDraft(row)),
            at: row.scheduledAt!.epochMilliseconds,
            posted: false,
            original: isOriginal(row.kind)
          })),
          ...made.filter(({ post }) => post.repostOf === null).map(({ post }) => ({
            suggestionId: null,
            kind: post.replyTo === null
              ? (post.quoteOf === null ? "post" as const : "quote" as const)
              : "reply" as const,
            text: post.text,
            at: post.createdAt.epochMilliseconds,
            posted: true,
            original: post.replyTo === null
          }))
        ]

        const partOf = new Map(scheduled.map((row) => [
          row.id as string,
          (row.links ?? []).flatMap((link) => link.type === "partOf" ? [link.id as SuggestionId] : [])
        ]))
        return new WeekPlan({
          accountId,
          timeZone,
          days: weekOf(days, planned, { timeZone, quietHours }).map((day) => ({
            day: day.day,
            gap: day.gap,
            posts: day.posts.map((post) => ({
              suggestionId: post.suggestionId as never,
              kind: post.kind,
              text: post.text,
              at: DateTime.makeUnsafe(post.at),
              posted: post.posted,
              partOf: post.suggestionId === null ? [] : partOf.get(post.suggestionId) ?? [],
              original: post.original,
              warnings: post.warnings
            }))
          }))
        })
      })

      const timing = Effect.fn("Plans.timing")(function*(userId: UserId, query: {
        readonly account: AccountId
        readonly kind: SuggestionKind
        readonly count?: number | undefined
      }) {
        const account = yield* accounts.get(userId, query.account)
        const clock = yield* settings.get(userId)
        const now = yield* DateTime.now
        const { heatmap } = yield* results.audience(userId, { account: query.account })

        const scheduled = yield* db.select({ at: suggestions.scheduledAt, kind: suggestions.kind }).from(suggestions)
          .where(and(
            eq(suggestions.userId, userId as `user_${string}`),
            eq(suggestions.accountId, query.account as `account_${string}`),
            eq(suggestions.status, "scheduled")
          )).pipe(Effect.orDie)
        const posted = account.xUserId === null ? [] : yield* db.select({ at: posts.createdAt }).from(posts).where(and(
          eq(posts.userId, userId as `user_${string}`),
          eq(posts.authorXUserId, account.xUserId),
          sql`${posts.post}->'replyTo' = 'null'::jsonb`,
          gte(posts.createdAt, DateTime.subtractDuration(now, Duration.days(1)))
        )).pipe(Effect.orDie)

        return nextSlots({
          now: now.epochMilliseconds,
          days: TIMING_DAYS,
          count: query.count ?? 3,
          heatmap,
          others: [
            ...scheduled.flatMap((other) =>
              isOriginal(other.kind) && other.at !== null ? [other.at.epochMilliseconds] : []
            ),
            ...posted.map((post) => post.at.epochMilliseconds)
          ],
          original: isOriginal(query.kind),
          clock
        }).map((slot) => ({ at: DateTime.makeUnsafe(slot.at), activity: slot.activity }))
      })

      return Plans.of({ week, timing })
    })
  )
}
