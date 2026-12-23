/**
 * The scheduler pass that claims due schedules and submits their occurrences.
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { ownerOf } from "@envoyos/identity/passkeys/Owner"
import { and, count, eq, lte, min, sql } from "drizzle-orm"
import { Clock, Effect, Exit } from "effect"

import { blockedRecheckMs } from "../Queue.ts"
import { nonTerminal, policies, runs } from "../Schema.ts"
import { policy } from "../WorkerPolicies.ts"
import { reconcileSchedules } from "./Declarations.ts"
import { invalidate } from "./Invalidate.ts"
import { busy, type Dispatch, enabled, submit, target } from "./Occurrences.ts"
import { due, preview } from "./Recurrence.ts"
import { schedules } from "./Schema.ts"

const runnable = (apps: ReadonlyArray<string> | undefined) =>
  and(
    enabled(apps),
    eq(schedules.deleted, false),
    eq(schedules.paused, false),
    sql`not exists (
      select 1 from ${policies} where ${policies.app}::text=${schedules.app}
      and ${policies.state} in ('draining','stopped')
    )`
  )

const ready = (now: number, apps: ReadonlyArray<string> | undefined) => and(runnable(apps), lte(schedules.nextAt, now))

/**
 * How many due schedules one pass advances. Schedules that fail do not count, so they cannot starve later ones.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const tickBatch = 32

// A schedule that fails this many passes in a row pauses with a reason, so it stops holding the pass back.
const strikeLimit = 3

const setAside = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const [schedule] = yield* tx.select().from(schedules).where(eq(schedules.id, id)).for("update")
      if (!schedule || schedule.paused) return

      yield* tx.update(schedules).set({
        paused: true,
        revision: schedule.revision + 1,
        skipReason: "Failed to start",
        lastSkippedAt: schedule.nextAt
      }).where(eq(schedules.id, id))
    })
  )
})

const tickPass = Effect.fn("Schedules.tick")(function*<D extends Dispatch<unknown>>(
  strikes: Map<string, number>,
  dispatch: D,
  apps?: ReadonlyArray<string>
) {
  const db = yield* Database

  yield* reconcileSchedules()

  const now = yield* Clock.currentTimeMillis

  // One due schedule in its own transaction. A failure keeps the due time, and the scan moves on.
  const advance = (id: string, app: string, installed: number | null) =>
    db.transaction((tx) => Effect.gen(function*() {
      // Acquire the same installation lock as workers before locking the schedule.
      const limits = installed !== null ? yield* policy(tx, app) : undefined
      const [schedule] = yield* tx.select().from(schedules).where(and(ready(now, apps), eq(schedules.id, id)))
        .for("update", { skipLocked: true })
      if (!schedule || schedule.nextAt === null) return false

      if (installed !== null) {
        const actor = yield* ownerOf(tx, schedule.owner)
        if (!actor) {
          yield* invalidate(tx, id, schedule.owner)
          yield* tx.update(schedules).set({
            paused: true,
            revision: schedule.revision + 1,
            skipReason: "Owner unavailable",
            lastSkippedAt: schedule.nextAt
          }).where(eq(schedules.id, id))
          return
        }
      }

      const job = yield* target(tx, schedule)
      // A job that owns its own periodic windows must never also receive owner-defined occurrences.
      if (job?.intervalMinutes !== undefined || job?.recurring && !schedule.declared) {
        yield* tx.update(schedules).set({ paused: true, revision: schedule.revision + 1 }).where(eq(schedules.id, id))
        return
      }

      const catchUpLimit = Math.min(schedule.catchUpLimit, limits?.capacity ?? schedule.catchUpLimit)
      const { times, nextAt } = yield* due({ ...schedule, catchUpLimit }, schedule.nextAt, now)
      const overlap = times.length > 0 && (yield* busy(tx, schedule))
      let skipped = times[0] !== schedule.nextAt
        ? { lastSkippedAt: schedule.nextAt, skipReason: times.length ? "Latest only" : "Missed" }
        : undefined

      if (limits && times.length && !overlap) {
        const [used] = yield* tx.select({ total: count() }).from(runs).where(
          and(eq(runs.app, app), inLiterals(runs.status, nonTerminal))
        )
        const eligible = times.filter((at) => schedule.expiresAfterMs === null || at + schedule.expiresAfterMs > now)
        if (used.total + eligible.length > limits.capacity) return false
      }

      for (const at of times) {
        if (overlap || schedule.expiresAfterMs !== null && at + schedule.expiresAfterMs <= now) {
          skipped = { lastSkippedAt: at, skipReason: overlap ? "Previous run active" : "Expired" }
          continue
        }
        yield* submit(tx, dispatch, schedule, job?.version, String(schedule.revision) + ":" + at, now, at)
      }

      if (schedule.misfire === "catch_up_all" && times.length === catchUpLimit && schedule.rule.kind !== "once") {
        const [extra] = yield* preview(schedule.rule, times[times.length - 1])
        if (extra <= now) skipped = { lastSkippedAt: extra, skipReason: "Catch-up limit" }
      }

      yield* tx.update(schedules).set({ nextAt, ...skipped }).where(eq(schedules.id, id))
    }))

  let cursor: { id: string; at: number } | undefined
  let remaining = tickBatch

  // Failed transactions retain their due time. Advance the scan independently so they
  // cannot monopolize a full batch and starve unrelated applications.
  while (remaining > 0) {
    const after = cursor ? sql`(${schedules.nextAt},${schedules.id}) > (${cursor.at},${cursor.id})` : undefined
    const pending = yield* db.select({
      id: schedules.id,
      at: schedules.nextAt,
      app: schedules.app,
      installed: schedules.installationRevision
    }).from(schedules)
      .where(and(ready(now, apps), after)).orderBy(schedules.nextAt, schedules.id).limit(remaining)
    if (!pending.length) break

    for (const { id, at, app, installed } of pending) {
      if (at === null) continue
      cursor = { id, at }

      const exit = yield* Effect.exit(advance(id, app, installed))
      if (Exit.isSuccess(exit)) {
        strikes.delete(id)
        if (exit.value !== false) remaining--
        continue
      }

      const attempt = (strikes.get(id) ?? 0) + 1
      yield* Effect.logWarning("Schedule failed to start", exit.cause).pipe(
        Effect.annotateLogs({ schedule: id, attempt })
      )
      if (attempt < strikeLimit) {
        strikes.set(id, attempt)
        continue
      }

      strikes.delete(id)
      yield* setAside(id).pipe(
        Effect.catchCause((cause) =>
          Effect.logError("Schedule failed to start", cause).pipe(Effect.annotateLogs({ schedule: id, attempt }))
        )
      )
    }
  }

  if (remaining < tickBatch) return Scheduler.Outcome.Worked()

  // A schedule still due waits for app capacity. Capacity frees slowly, so a recheck every few seconds is enough.
  const [upcoming] = yield* db.select({ next: min(schedules.nextAt) }).from(schedules).where(runnable(apps))
  const blocked = upcoming.next !== null && upcoming.next <= now

  return Scheduler.idleUntil(blocked ? now + blockedRecheckMs : upcoming.next)
})

/**
 * Claims due schedules and commits their occurrences and cursor updates atomically. Each schedule advances in its own
 * transaction. A failure keeps its due time and is logged, and a schedule that fails 3 passes in a row pauses with the
 * reason `Failed to start`. The returned pass keeps those counts, so run the same value on every pass.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const tick = <D extends Dispatch<unknown>>(dispatch: D, apps?: ReadonlyArray<string>) =>
  tickPass(new Map(), dispatch, apps)
