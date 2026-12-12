import { changesOf } from "@envoyos/tide-domain/capture/ChangeHistory"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import { and, eq, inArray, sql } from "drizzle-orm"
import { chunksOf, groupBy } from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Executor } from "../../platform/db/Database.ts"
import type { OwnedRow } from "../users/tables.ts"
import { accountDaily, audienceBreakdown, audienceHourly, postAnalytics, videoDaily } from "./tables.ts"

type Row<T extends { $inferInsert: object }> = OwnedRow<T>

/**
 * A post's metrics as one capture of the account's analytics saw them.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostAnalyticsSeen {
  readonly accountId: AccountId
  readonly xPostId: string
  readonly capturedAt: DateTime.Utc
  readonly metrics: Readonly<Record<string, number>>
}

/**
 * What one capture held of the user's accounts' analytics.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AnalyticsRows {
  readonly posts: ReadonlyArray<PostAnalyticsSeen>
  readonly daily: ReadonlyArray<Row<typeof accountDaily>>
  readonly hourly: ReadonlyArray<Row<typeof audienceHourly>>
  readonly breakdown: ReadonlyArray<Row<typeof audienceBreakdown>>
  readonly video: ReadonlyArray<Row<typeof videoDaily>>
}

const CHUNK = 500

const sameMetrics = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...keys].every((key) => (a[key] ?? 0) === (b[key] ?? 0))
}

/**
 * The user's accounts' analytics, written from parsed captures: each post's metrics whenever they changed, and the
 * daily, hourly, audience and video series as X last reported them (a later report of the same day replaces it, an
 * earlier one parsed later doesn't), whatever order captures are parsed in.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Analytics extends Context.Service<Analytics, {
  readonly save: (executor: Executor, userId: UserId, rows: AnalyticsRows) => Effect.Effect<void>
}>()("@envoyos/tide-server/Analytics") {
  static readonly layer = Layer.succeed(
    Analytics,
    Analytics.of({
      save: Effect.fn("Analytics.save")(function*(executor: Executor, userId: UserId, rows: AnalyticsRows) {
        const owner = userId as `user_${string}`

        // Each post's metrics, a row wherever they differ from the ones before them in time, wherever that is.
        const history = new Map<string, Array<{ at: number; value: Readonly<Record<string, number>> }>>()
        for (const chunk of chunksOf([...new Set(rows.posts.map((post) => post.xPostId))], CHUNK)) {
          const stored = yield* executor.select().from(postAnalytics)
            .where(and(eq(postAnalytics.userId, owner), inArray(postAnalytics.xPostId, chunk)))
          for (const row of stored) {
            const key = `${row.accountId}:${row.xPostId}`
            const list = history.get(key) ?? []
            list.push({ at: row.capturedAt.epochMilliseconds, value: row.metrics })
            history.set(key, list)
          }
        }
        for (
          const [key, group] of Object.entries(groupBy(rows.posts, (post) => `${post.accountId}:${post.xPostId}`))
        ) {
          const { accountId, xPostId } = group[0]!
          const changes = changesOf(
            history.get(key) ?? [],
            group.map((post) => ({ at: post.capturedAt.epochMilliseconds, value: post.metrics })),
            sameMetrics
          )
          if (changes.remove.length > 0) {
            yield* executor.delete(postAnalytics).where(and(
              eq(postAnalytics.userId, owner),
              eq(postAnalytics.accountId, accountId as `account_${string}`),
              eq(postAnalytics.xPostId, xPostId),
              inArray(postAnalytics.capturedAt, changes.remove.map((at) => DateTime.makeUnsafe(at)))
            ))
          }
          for (const chunk of chunksOf(changes.insert, CHUNK)) {
            yield* executor.insert(postAnalytics).values(chunk.map((point) => ({
              userId: owner,
              accountId: accountId as `account_${string}`,
              xPostId,
              capturedAt: DateTime.makeUnsafe(point.at),
              impressions: point.value["Impressions"] ?? 0,
              metrics: point.value
            }))).onConflictDoNothing()
          }
        }

        // The rows carry the domain's branded ids; the columns take their text form. The cast is that conversion, here once.
        // One capture can report the same day twice (analytics opened again); Postgres refuses an upsert that touches a
        // row twice, so only the latest report of each key goes in, matching what a later capture would do.
        const own = <T extends { readonly reportedAt?: DateTime.Utc | undefined }>(
          list: ReadonlyArray<T>,
          key: (row: T) => string
        ) => {
          const latest = new Map<string, T>()
          for (const row of list) {
            const before = latest.get(key(row))
            const at = (value: T) => value.reportedAt?.epochMilliseconds ?? 0
            if (before === undefined || at(row) >= at(before)) latest.set(key(row), row)
          }
          return chunksOf([...latest.values()].map((row) => ({ ...row, userId: owner } as never)), CHUNK)
        }
        // A later report of the same day or hour replaces the count; an earlier one, parsed later, doesn't.
        const count = {
          count: sql`excluded.count`,
          reportedAt: sql`excluded.reported_at`,
          parserVersion: sql`excluded.parser_version`
        }
        const newer = (table: { reportedAt: unknown }) => sql`excluded.reported_at >= ${table.reportedAt}`
        for (
          const chunk of own(
            rows.daily,
            (row) => `${row.accountId}|${row.day.epochMilliseconds}|${row.metric}|${row.verified}`
          )
        ) {
          yield* executor.insert(accountDaily).values(chunk).onConflictDoUpdate({
            target: [
              accountDaily.userId,
              accountDaily.accountId,
              accountDaily.day,
              accountDaily.metric,
              accountDaily.verified
            ],
            set: count,
            setWhere: newer(accountDaily)
          })
        }
        for (const chunk of own(rows.hourly, (row) => `${row.accountId}|${row.hour.epochMilliseconds}|${row.metric}`)) {
          yield* executor.insert(audienceHourly).values(chunk).onConflictDoUpdate({
            target: [audienceHourly.userId, audienceHourly.accountId, audienceHourly.hour, audienceHourly.metric],
            set: count,
            setWhere: newer(audienceHourly)
          })
        }
        for (
          const chunk of own(
            rows.breakdown,
            (row) => `${row.accountId}|${row.day.epochMilliseconds}|${row.dimension}|${row.value}|${row.metric}`
          )
        ) {
          yield* executor.insert(audienceBreakdown).values(chunk).onConflictDoUpdate({
            target: [
              audienceBreakdown.userId,
              audienceBreakdown.accountId,
              audienceBreakdown.day,
              audienceBreakdown.dimension,
              audienceBreakdown.value,
              audienceBreakdown.metric
            ],
            set: count,
            setWhere: newer(audienceBreakdown)
          })
        }
        for (const chunk of own(rows.video, (row) => `${row.accountId}|${row.day.epochMilliseconds}|${row.metric}`)) {
          yield* executor.insert(videoDaily).values(chunk).onConflictDoUpdate({
            target: [videoDaily.userId, videoDaily.accountId, videoDaily.day, videoDaily.metric],
            set: count,
            setWhere: newer(videoDaily)
          })
        }
      }, Effect.orDie)
    })
  )
}
