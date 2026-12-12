import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { AccountProgress, type Done, progressOf } from "@envoyos/tide-domain/cadence/Cadence"
import type { NotFound } from "@envoyos/tide-domain/Errors"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { and, eq, gte, inArray, isNull, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { posts } from "../posts/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { suggestions } from "../suggestions/tables.ts"

const LONG_KINDS = ["article", "videoIdea", "visual"] as const

/**
 * How far each account got against its cadence, on the owner's clock: today's posts and replies, this week's threads
 * (an original the account replied to itself) and this month's long pieces (articles, video ideas and visuals posted),
 * plus suggestions the owner said were posted that no capture showed yet, each counted once by kind.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Progress extends Context.Service<Progress, {
  /** What one account did today, this week and this month. */
  readonly done: (userId: UserId, account: Account) => Effect.Effect<Done>
  /** Every account's cadence and progress, or one account's; `null` progress without a cadence. */
  readonly list: (
    userId: UserId,
    query: { readonly account?: AccountId | undefined }
  ) => Effect.Effect<ReadonlyArray<AccountProgress>, NotFound>
}>()("@envoyos/tide-server/Progress") {
  static readonly layer = Layer.effect(
    Progress,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const settings = yield* UserSettings

      const done = Effect.fn("Progress.done")(function*(userId: UserId, account: Account) {
        const owner = userId as `user_${string}`
        const { timeZone } = yield* settings.get(userId)
        const now = DateTime.makeZonedUnsafe(yield* DateTime.now, { timeZone })
        const dayStart = DateTime.toUtc(DateTime.startOf(now, "day"))
        const weekStart = DateTime.toUtc(DateTime.startOf(now, "week"))
        const monthStart = DateTime.toUtc(DateTime.startOf(now, "month"))
        const since = DateTime.min(weekStart, dayStart)

        const own = account.xUserId === null ? [] : yield* db.select({ post: posts.post }).from(posts).where(and(
          eq(posts.userId, owner),
          eq(posts.authorXUserId, account.xUserId),
          gte(posts.createdAt, since),
          isNull(posts.deletedAt),
          sql`${posts.post}->>'repostOf' is null`
        )).pipe(Effect.orDie)
        const made = own.map((row) => row.post)
        const today = made.filter((post) => DateTime.isGreaterThanOrEqualTo(post.createdAt, dayStart))
        const selfReplies = made.filter((post) =>
          post.replyTo?.userId === account.xUserId && DateTime.isGreaterThanOrEqualTo(post.createdAt, weekStart)
        )

        // Posted suggestions: long pieces this month, and what the owner said was posted before any capture showed it.
        const said = yield* db.select({
          kind: suggestions.kind,
          postedPostId: suggestions.postedPostId,
          at: suggestions.updatedAt
        }).from(suggestions).where(and(
          eq(suggestions.userId, owner),
          eq(suggestions.accountId, account.id as `account_${string}`),
          eq(suggestions.status, "posted"),
          gte(suggestions.updatedAt, DateTime.min(monthStart, since)),
          or(inArray(suggestions.kind, [...LONG_KINDS]), isNull(suggestions.postedPostId))
        )).pipe(Effect.orDie)
        const uncaptured = (kinds: ReadonlyArray<string>, from: DateTime.Utc) =>
          said.filter((row) =>
            row.postedPostId === null && kinds.includes(row.kind) && DateTime.isGreaterThanOrEqualTo(row.at, from)
          ).length

        return {
          posts: today.filter((post) => post.replyTo === null).length + uncaptured(["post", "quote"], dayStart),
          replies: today.filter((post) => post.replyTo !== null && post.replyTo.userId !== account.xUserId).length +
            uncaptured(["reply", "mentionReply"], dayStart),
          threadsThisWeek: new Set(selfReplies.map((post) => post.conversationId)).size +
            uncaptured(["thread"], weekStart),
          longThisMonth: said.filter((row) =>
            (LONG_KINDS as ReadonlyArray<string>).includes(row.kind) &&
            DateTime.isGreaterThanOrEqualTo(row.at, monthStart)
          ).length
        } satisfies Done
      })

      const list = Effect.fn("Progress.list")(function*(
        userId: UserId,
        query: { readonly account?: AccountId | undefined }
      ) {
        const of = query.account === undefined
          ? yield* accounts.list(userId)
          : [yield* accounts.get(userId, query.account)]
        return yield* Effect.forEach(of, (account) =>
          Effect.gen(function*() {
            const { cadence } = yield* memory.brief(userId, account.id)
            if (cadence === null) return new AccountProgress({ accountId: account.id, cadence: null, progress: null })
            const { _tag: _, ...target } = cadence
            return new AccountProgress({
              accountId: account.id,
              cadence: target,
              progress: progressOf(target, yield* done(userId, account))
            })
          }), { concurrency: 4 })
      })

      return Progress.of({ done, list })
    })
  )
}
