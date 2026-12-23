/**
 * Retention targets for workflow runs, schedule occurrences, tool flow receipts and step content.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, eq, exists, inArray, lt, notExists, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { alias } from "drizzle-orm/pg-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { occurrences, schedules } from "./scheduling/Schema.ts"
import { runs, steps, terminal, toolRuns } from "./Schema.ts"

const child = alias(runs, "child")

// Inline the terminal statuses as literals. As bound parameters, a cached generic plan cannot prove the runs_finished
// predicate and scans the table instead.
const statuses = sql.raw(terminal.map((status) => `'${status}'`).join(", "))

/**
 * Deletes terminal runs last updated before `before`, oldest first. Attempts, history, steps, approvals, reports and
 * occurrences go by cascade. A run that a live child still names as its parent stays.
 *
 * Deleting a run frees its replay key, so a submission with the same key afterwards starts a new run.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneRuns: Prune<EffectDrizzleQueryError> = Effect.fn("Workflows.pruneRuns")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: runs.id }).from(runs).where(and(
      sql`${runs.status} IN (${statuses})`,
      lt(runs.updated, before),
      notExists(
        db.select({ id: child.id }).from(child).where(
          and(eq(child.parent, runs.id), sql`${child.status} NOT IN (${statuses})`)
        )
      )
    )).orderBy(runs.updated).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(runs).where(inArray(runs.id, batch)).returning({ id: runs.id })
    return deleted.length
  }
)

/**
 * Deletes schedule occurrences submitted before `before` whose run has ended. The run keeps its own retention.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneOccurrences: Prune<EffectDrizzleQueryError> = Effect.fn("Workflows.pruneOccurrences")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ schedule: occurrences.schedule, key: occurrences.key }).from(occurrences)
      .innerJoin(runs, eq(runs.id, occurrences.run))
      .where(and(lt(occurrences.submittedAt, before), sql`${runs.status} IN (${statuses})`))
      .orderBy(occurrences.submittedAt).limit(limit).for("update", { of: occurrences, skipLocked: true })

    const deleted = yield* db.delete(occurrences).where(sql`(${occurrences.schedule}, ${occurrences.key}) in ${batch}`)
      .returning({ key: occurrences.key })
    return deleted.length
  }
)

/**
 * Deletes completed and failed tool flow receipts last updated before `before`. Ready, pending and running receipts
 * stay, because their unique trigger key is what prevents a second delivery.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneToolRuns: Prune<EffectDrizzleQueryError> = Effect.fn("Workflows.pruneToolRuns")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: toolRuns.id }).from(toolRuns).where(and(
      inArray(toolRuns.status, ["completed", "failed"]),
      lt(toolRuns.updated, before)
    )).orderBy(toolRuns.updated).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(toolRuns).where(inArray(toolRuns.id, batch)).returning({ id: toolRuns.id })
    return deleted.length
  }
)

/**
 * Deletes the step content of journaled terminal runs last updated before `before`. The run, its replay key and its
 * journal flag stay, so a duplicate cannot repeat an effect. Paused work has no expiry here. Returns the number of runs
 * whose steps were removed.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const expireSteps: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Workflows.expireSteps")(
  function*(before: number, limit: number) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const batch = yield* tx.select({ id: runs.id }).from(runs).where(and(
          eq(runs.journaled, true),
          sql`${runs.status} IN (${statuses})`,
          lt(runs.updated, before),
          exists(tx.select({ run: steps.run }).from(steps).where(eq(steps.run, runs.id)))
        )).orderBy(runs.updated, runs.id).limit(limit).for("update", { skipLocked: true })

        if (batch.length) yield* tx.delete(steps).where(inArray(steps.run, batch.map((row) => row.id)))
        return batch.length
      })
    )
  }
)

/**
 * Deletes deleted schedules once no occurrence names them. Occurrences follow their runs out under the `runs` window,
 * so a deleted schedule goes on the pass after its last occurrence. A schedule has no deletion time, so `before` is
 * not read.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneSchedules: Prune<EffectDrizzleQueryError> = Effect.fn("Workflows.pruneSchedules")(
  function*(_before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: schedules.id }).from(schedules).where(and(
      eq(schedules.deleted, true),
      notExists(db.select({ key: occurrences.key }).from(occurrences).where(eq(occurrences.schedule, schedules.id)))
    )).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(schedules).where(inArray(schedules.id, batch)).returning({ id: schedules.id })
    return deleted.length
  }
)
