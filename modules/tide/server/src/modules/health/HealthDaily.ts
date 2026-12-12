import type { NotFound } from "@envoyos/tide-domain/Errors"
import { flagsOf, newFlags } from "@envoyos/tide-domain/health/Flags"
import { type FlagCode, HealthDay, HealthToday } from "@envoyos/tide-domain/health/Health"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { boundsOf, dayOf } from "@envoyos/tide-domain/plan/Plan"
import { median } from "@envoyos/tide-domain/results/Median"
import { and, arrayContains, desc, eq, gte, isNull, lt, lte, max, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { postAnalytics } from "../analytics/tables.ts"
import { captures } from "../capture/tables.ts"
import { MemoryReads } from "../memory/MemoryReads.ts"
import { peopleSnapshots, relationshipChanges } from "../people/tables.ts"
import { posts } from "../posts/tables.ts"
import { UserSettings } from "../settings/UserSettings.ts"
import { accountHealthDaily } from "./tables.ts"

const DAY = 86_400_000

type Row = typeof accountHealthDaily.$inferSelect

const toDay = (row: Row) =>
  new HealthDay({
    accountId: row.accountId as AccountId,
    day: row.day,
    reachMedian7d: row.reachMedian7d,
    reachMedian28d: row.reachMedian28d,
    engagementRate7d: row.engagementRate7d,
    followersDelta7d: row.followersDelta7d,
    posts7d: row.posts7d,
    replies7d: row.replies7d,
    unfollows7d: row.unfollows7d,
    unfollowsWeeklyAvg28d: row.unfollowsWeeklyAvg28d,
    postsLast3d: row.postsLast3d,
    postsToday: row.postsToday,
    lastCaptureAt: row.lastCaptureAt,
    flags: row.flags,
    explanation: row.explanation
  })

/**
 * The day before `day` (`YYYY-MM-DD`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const dayBefore = (day: string) =>
  DateTime.formatIsoDate(DateTime.makeUnsafe(Date.parse(`${day}T12:00:00Z`) - DAY))

/**
 * Each account's health, one row a day on the owner's clock: reach medians over 7 and 28 days (impressions from the
 * latest analytics, else views), engagement, follower change, posts, replies and unfollows, the last capture, and
 * the flags (`flagsOf`, with the brief's cadence). Computing a day again rewrites it; its explanation stays while its
 * flags do.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class HealthDaily extends Context.Service<HealthDaily, {
  /** Computes and stores one day; the row and the flags new since the day before. */
  readonly compute: (
    userId: UserId,
    accountId: AccountId,
    day: string
  ) => Effect.Effect<{ readonly day: HealthDay; readonly newFlags: ReadonlyArray<FlagCode> }>
  /** The account's days, newest first. */
  readonly list: (
    userId: UserId,
    query: { readonly account: AccountId; readonly days: number }
  ) => Effect.Effect<ReadonlyArray<HealthDay>, NotFound>
  /** Each account's latest day with flags, from yesterday or today: Home's banner. */
  readonly today: (userId: UserId) => Effect.Effect<ReadonlyArray<HealthToday>>
  /** The first day of the run of days `code` has been raised up to `day`. */
  readonly firstDay: (userId: UserId, accountId: AccountId, day: string, code: FlagCode) => Effect.Effect<string>
  /** Stores a day's explanation. */
  readonly explained: (userId: UserId, accountId: AccountId, day: string, text: string) => Effect.Effect<void>
}>()("@envoyos/tide-server/HealthDaily") {
  static readonly layer = Layer.effect(
    HealthDaily,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts
      const memory = yield* MemoryReads
      const settings = yield* UserSettings
      const key = (userId: UserId, accountId: AccountId) =>
        and(
          eq(accountHealthDaily.userId, userId as `user_${string}`),
          eq(accountHealthDaily.accountId, accountId as `account_${string}`)
        )

      const compute = Effect.fn("HealthDaily.compute")(function*(userId: UserId, accountId: AccountId, day: string) {
        const owner = userId as `user_${string}`
        const account = yield* accounts.get(userId, accountId).pipe(Effect.orDie)
        const { timeZone } = yield* settings.get(userId)
        const { end, start } = boundsOf(day, timeZone)
        const at = (ms: number) => DateTime.makeUnsafe(ms)
        const me = account.verifiedAt === null ? null : account.xUserId

        // The account's own posts of 28 days to the day's end, with their latest numbers.
        const latest = db.selectDistinctOn([postAnalytics.xPostId], {
          xPostId: postAnalytics.xPostId,
          impressions: postAnalytics.impressions,
          metrics: postAnalytics.metrics
        }).from(postAnalytics).where(and(
          eq(postAnalytics.userId, owner),
          eq(postAnalytics.accountId, accountId as `account_${string}`),
          lt(postAnalytics.capturedAt, at(end))
        )).orderBy(postAnalytics.xPostId, desc(postAnalytics.capturedAt)).as("latest")
        const own = me === null ? [] : yield* db.select({
          post: posts.post,
          impressions: latest.impressions,
          metrics: latest.metrics
        }).from(posts).leftJoin(latest, eq(latest.xPostId, posts.xPostId)).where(and(
          eq(posts.userId, owner),
          eq(posts.authorXUserId, me),
          gte(posts.createdAt, at(end - 28 * DAY)),
          lt(posts.createdAt, at(end)),
          isNull(posts.deletedAt),
          sql`${posts.post}->>'repostOf' is null`
        )).pipe(Effect.orDie)
        const since = (days: number) => own.filter((row) => row.post.createdAt.epochMilliseconds >= end - days * DAY)
        const reach = (rows: typeof own) =>
          median(
            rows.filter((row) => row.post.replyTo === null).map((row) => row.impressions ?? row.post.counts.views ?? 0)
          )
        const week = since(7)
        const seen = week.reduce((sum, row) => sum + (row.impressions ?? row.post.counts.views ?? 0), 0)
        const engaged = week.reduce((sum, row) => sum + (row.metrics?.["Engagements"] ?? 0), 0)
        const originals = (rows: typeof own) => rows.filter((row) => row.post.replyTo === null).length

        const followersAt = (ms: number) =>
          me === null ?
            Effect.succeed(undefined) :
            db.select({ followers: peopleSnapshots.followers }).from(peopleSnapshots)
              .where(and(
                eq(peopleSnapshots.userId, owner),
                eq(peopleSnapshots.xUserId, me),
                lte(peopleSnapshots.capturedAt, at(ms))
              )).orderBy(desc(peopleSnapshots.capturedAt)).limit(1).pipe(
                Effect.map(([row]) => row?.followers),
                Effect.orDie
              )
        const followersNow = yield* followersAt(end)
        const followersBefore = yield* followersAt(end - 7 * DAY)
        const unfollows = yield* db.select({ at: relationshipChanges.at }).from(relationshipChanges).where(and(
          eq(relationshipChanges.userId, owner),
          eq(relationshipChanges.accountId, accountId as `account_${string}`),
          eq(relationshipChanges.change, "unfollowedBy"),
          gte(relationshipChanges.at, at(end - 28 * DAY)),
          lt(relationshipChanges.at, at(end))
        )).pipe(Effect.orDie)
        const [capture] = yield* db.select({ at: max(captures.receivedAt) }).from(captures).where(and(
          eq(captures.userId, owner),
          arrayContains(captures.accountIds, [accountId]),
          lt(captures.receivedAt, at(end))
        )).pipe(Effect.orDie)

        const numbers = {
          reachMedian7d: reach(week),
          reachMedian28d: reach(own),
          engagementRate7d: seen === 0 ? null : engaged / seen,
          followersDelta7d: followersNow === undefined || followersBefore === undefined
            ? null
            : followersNow - followersBefore,
          posts7d: originals(week),
          replies7d: week.length - originals(week),
          unfollows7d: unfollows.filter((row) => row.at.epochMilliseconds >= end - 7 * DAY).length,
          unfollowsWeeklyAvg28d: unfollows.length / 4,
          postsLast3d: originals(since(3)),
          postsToday: own.filter((row) => row.post.replyTo === null && row.post.createdAt.epochMilliseconds >= start)
            .length,
          lastCaptureAt: capture?.at ?? null
        }
        const { cadence } = yield* memory.brief(userId, accountId)
        const flags = flagsOf(
          { ...numbers, lastCaptureAt: numbers.lastCaptureAt?.epochMilliseconds ?? null },
          cadence,
          end
        )

        const [before] = yield* db.select().from(accountHealthDaily).where(
          and(key(userId, accountId), eq(accountHealthDaily.day, dayBefore(day)))
        ).pipe(Effect.orDie)
        const [stored] = yield* db.select({
          flags: accountHealthDaily.flags,
          explanation: accountHealthDaily.explanation
        })
          .from(accountHealthDaily).where(and(key(userId, accountId), eq(accountHealthDaily.day, day))).pipe(
            Effect.orDie
          )
        // An explanation is of its flags: it goes when they change.
        const sameFlags = stored !== undefined &&
          stored.flags.map((flag) => flag.code).join() === flags.map((flag) => flag.code).join()
        const row = {
          userId: owner,
          accountId: accountId as `account_${string}`,
          day,
          ...numbers,
          flags,
          explanation: sameFlags ? stored.explanation : null,
          computedAt: yield* DateTime.now
        }
        yield* db.insert(accountHealthDaily).values(row).onConflictDoUpdate({
          target: [accountHealthDaily.userId, accountHealthDaily.accountId, accountHealthDaily.day],
          set: row
        }).pipe(Effect.orDie)
        return { day: toDay(row), newFlags: newFlags(flags, before?.flags ?? []) }
      })

      const list = Effect.fn("HealthDaily.list")(function*(
        userId: UserId,
        query: { readonly account: AccountId; readonly days: number }
      ) {
        yield* accounts.get(userId, query.account)
        const rows = yield* db.select().from(accountHealthDaily).where(key(userId, query.account))
          .orderBy(desc(accountHealthDaily.day)).limit(query.days).pipe(Effect.orDie)
        return rows.map(toDay)
      })

      const today = Effect.fn("HealthDaily.today")(function*(userId: UserId) {
        const { timeZone } = yield* settings.get(userId)
        const now = yield* DateTime.now
        const yesterday = dayOf(now.epochMilliseconds - DAY, timeZone)
        const rows = yield* db.selectDistinctOn([accountHealthDaily.accountId]).from(accountHealthDaily).where(and(
          eq(accountHealthDaily.userId, userId as `user_${string}`),
          gte(accountHealthDaily.day, yesterday)
        )).orderBy(accountHealthDaily.accountId, desc(accountHealthDaily.day)).pipe(Effect.orDie)
        const active = new Set((yield* accounts.list(userId)).map((account) => account.id as string))
        return rows.filter((row) => row.flags.length > 0 && active.has(row.accountId)).map((row) =>
          new HealthToday({
            accountId: row.accountId as AccountId,
            day: row.day,
            flags: row.flags,
            explanation: row.explanation
          })
        )
      })

      const firstDay = Effect.fn("HealthDaily.firstDay")(function*(
        userId: UserId,
        accountId: AccountId,
        day: string,
        code: FlagCode
      ) {
        const rows = yield* db.select({ day: accountHealthDaily.day, flags: accountHealthDaily.flags })
          .from(accountHealthDaily).where(and(key(userId, accountId), lte(accountHealthDaily.day, day)))
          .orderBy(desc(accountHealthDaily.day)).limit(60).pipe(Effect.orDie)
        let first = day
        for (const row of rows) {
          if (row.day !== first && row.day !== dayBefore(first)) break
          if (!row.flags.some((flag) => flag.code === code)) break
          first = row.day
        }
        return first
      })

      const explained = Effect.fn("HealthDaily.explained")(function*(
        userId: UserId,
        accountId: AccountId,
        day: string,
        text: string
      ) {
        yield* db.update(accountHealthDaily).set({ explanation: text })
          .where(and(key(userId, accountId), eq(accountHealthDaily.day, day))).pipe(Effect.orDie)
      })

      return HealthDaily.of({ compute, list, today, firstDay, explained })
    })
  )
}
