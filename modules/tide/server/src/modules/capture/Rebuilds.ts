import { Rebuild, type RebuildReport, type RebuildSelection } from "@envoyos/tide-domain/capture/Rebuild"
import type { CaptureId, RebuildId, UserId } from "@envoyos/tide-domain/Ids"
import { PARSER_VERSION } from "@envoyos/tide-x/ParserVersion"
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { CaptureParsing } from "./CaptureParsing.ts"
import { captures, rebuilds } from "./tables.ts"

/** Settings lists this many rebuilds. */
const HISTORY = 20

/**
 * A dry run reads at most this many captures unless told otherwise.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const DRY_RUN_SAMPLE = 20

type Row = typeof rebuilds.$inferSelect

const toRebuild = (row: Row) =>
  new Rebuild({
    id: row.id as RebuildId,
    dryRun: row.dryRun,
    status: row.status,
    selection: row.selection,
    total: row.captureIds.length,
    done: row.done,
    failed: row.failed,
    parserVersion: row.parserVersion,
    report: row.report,
    error: row.error,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt
  })

/**
 * `count` captures spread evenly over `ids` (in their order), all of them when there are no more: a dry run's sample
 * sees old and new captures alike.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sampleOf = <A>(ids: ReadonlyArray<A>, count: number): ReadonlyArray<A> => {
  if (ids.length <= count) return ids
  if (count <= 0) return []
  const step = ids.length / count
  return Array.from({ length: count }, (_, index) => ids[Math.floor(index * step)]!)
}

/**
 * Rebuilds of a user's tables from their stored captures: a rebuild selects captures (by when they arrived, the parser
 * version that last read them, their status), keeps the selection in order, and reads them again with the current
 * parser a slice at a time (`RebuildCaptures`, which carries on from the last slice after a restart), recording how
 * far it got and how many failed. A dry run reads a sample of the selection in transactions it rolls back and reports
 * what would change. Each user's rebuilds are their own.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Rebuilds extends Context.Service<Rebuilds, {
  /** A new rebuild of the captures `selection` picks (a dry run reads `sample` of them); not started. */
  readonly create: (
    userId: UserId,
    selection: RebuildSelection,
    options: { readonly dryRun: boolean; readonly sample?: number | undefined }
  ) => Effect.Effect<Rebuild>
  /** Reads `count` of the rebuild's captures from `start`, `pause` apart, and records the progress. */
  readonly runSlice: (
    userId: UserId,
    id: RebuildId,
    start: number,
    count: number,
    pause: Duration.Duration
  ) => Effect.Effect<void>
  /** A dry run's reading of its sample, rolled back, its report kept on the rebuild. */
  readonly dryRun: (userId: UserId, id: RebuildId) => Effect.Effect<void>
  /** Ends the rebuild: done, or failed with why. */
  readonly finish: (userId: UserId, id: RebuildId, error: string | null) => Effect.Effect<void>
  readonly get: (userId: UserId, id: RebuildId) => Effect.Effect<Rebuild | undefined>
  /** The user's latest rebuilds, newest first. */
  readonly list: (userId: UserId) => Effect.Effect<ReadonlyArray<Rebuild>>
}>()("@envoyos/tide-server/Rebuilds") {
  static readonly layer = Layer.effect(
    Rebuilds,
    Effect.gen(function*() {
      const db = yield* Database
      const parsing = yield* CaptureParsing
      const owned = (userId: UserId, id: RebuildId) =>
        and(eq(rebuilds.userId, userId as `user_${string}`), eq(rebuilds.id, id as `rebuild_${string}`))
      const rowOf = (userId: UserId, id: RebuildId) =>
        db.select().from(rebuilds).where(owned(userId, id)).pipe(Effect.map((rows) => rows[0]), Effect.orDie)

      const create = Effect.fn("Rebuilds.create")(function*(
        userId: UserId,
        selection: RebuildSelection,
        options: { readonly dryRun: boolean; readonly sample?: number | undefined }
      ) {
        const selected = yield* db.select({ id: captures.id }).from(captures).where(and(
          eq(captures.userId, userId as `user_${string}`),
          selection.from === null ? undefined : gte(captures.receivedAt, selection.from),
          selection.to === null ? undefined : lt(captures.receivedAt, selection.to),
          selection.belowVersion === null
            ? undefined
            : or(isNull(captures.parserVersion), lt(captures.parserVersion, selection.belowVersion)),
          selection.statuses.length === 0 ? undefined : inArray(captures.status, [...selection.statuses])
        )).orderBy(asc(captures.receivedAt), asc(captures.id)).pipe(Effect.orDie)
        const ids = selected.map((row) => row.id as string)

        const [row] = yield* db.insert(rebuilds).values({
          userId: userId as `user_${string}`,
          id: typeid("rebuild").toString() as `rebuild_${string}`,
          dryRun: options.dryRun,
          status: "running",
          selection,
          captureIds: options.dryRun ? [...sampleOf(ids, options.sample ?? DRY_RUN_SAMPLE)] : ids,
          done: 0,
          failed: 0,
          parserVersion: PARSER_VERSION,
          report: null,
          error: null,
          startedAt: yield* DateTime.now,
          finishedAt: null
        }).returning().pipe(Effect.orDie)
        return toRebuild(row!)
      })

      const runSlice = Effect.fn("Rebuilds.runSlice")(function*(
        userId: UserId,
        id: RebuildId,
        start: number,
        count: number,
        pause: Duration.Duration
      ) {
        const row = yield* rowOf(userId, id)
        if (row === undefined) return
        const slice = row.captureIds.slice(start, start + count)
        let failed = 0
        for (const [index, captureId] of slice.entries()) {
          if (index > 0 && Duration.isGreaterThan(pause, Duration.zero)) yield* Effect.sleep(pause)
          const outcome = yield* parsing.parse(userId, captureId as CaptureId)
          if (outcome?.status === "failed") failed += 1
        }
        // The cursor only moves forward: a slice read again after a restart counts once.
        yield* db.update(rebuilds).set({
          done: sql`greatest(${rebuilds.done}, ${start + slice.length})`,
          failed: sql`${rebuilds.failed} + ${row.done >= start + slice.length ? 0 : failed}`
        }).where(owned(userId, id)).pipe(Effect.orDie)
      })

      const dryRun = Effect.fn("Rebuilds.dryRun")(function*(userId: UserId, id: RebuildId) {
        const row = yield* rowOf(userId, id)
        if (row === undefined) return
        const report: { -readonly [K in keyof RebuildReport]: RebuildReport[K] } = {
          sampled: 0,
          failuresBefore: 0,
          failuresAfter: 0,
          tables: {}
        }
        const tables: Record<string, { added: number; changed: number }> = {}
        for (const captureId of row.captureIds) {
          const diff = yield* parsing.preview(userId, captureId as CaptureId)
          if (diff === undefined) continue
          report.sampled += 1
          report.failuresBefore += diff.failuresBefore
          report.failuresAfter += diff.failuresAfter
          for (const [name, change] of Object.entries(diff.tables)) {
            const sum = tables[name] ?? { added: 0, changed: 0 }
            sum.added += change.added
            sum.changed += change.changed
            tables[name] = sum
          }
        }
        report.tables = tables
        yield* db.update(rebuilds).set({ report, done: report.sampled }).where(owned(userId, id)).pipe(Effect.orDie)
      })

      const finish = Effect.fn("Rebuilds.finish")(function*(userId: UserId, id: RebuildId, error: string | null) {
        yield* db.update(rebuilds).set({
          status: error === null ? "done" : "failed",
          error,
          finishedAt: yield* DateTime.now
        }).where(owned(userId, id)).pipe(Effect.orDie)
      })

      const get = Effect.fn("Rebuilds.get")(function*(userId: UserId, id: RebuildId) {
        const row = yield* rowOf(userId, id)
        return row === undefined ? undefined : toRebuild(row)
      })

      const list = Effect.fn("Rebuilds.list")(function*(userId: UserId) {
        const rows = yield* db.select().from(rebuilds).where(eq(rebuilds.userId, userId as `user_${string}`))
          .orderBy(desc(rebuilds.startedAt)).limit(HISTORY).pipe(Effect.orDie)
        return rows.map(toRebuild)
      })

      return Rebuilds.of({ create, runSlice, dryRun, finish, get, list })
    })
  )
}
