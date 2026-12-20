/**
 * Close old leases before swapping a database. Rebuild only the app's desired, future work.
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import type { Transaction } from "@envoyos/database/Database"
import type { Timer } from "@envoyos/sdk/Jobs"
import { and, count, eq, isNotNull } from "drizzle-orm"
import { Effect } from "effect"

import { pauseStep, unfinished } from "./Journal.ts"
import { due } from "./scheduling/Recurrence.ts"
import { schedules } from "./scheduling/Schema.ts"
import { timerOperation } from "./scheduling/Timers.ts"
import { attempts, nonTerminal, runs } from "./Schema.ts"
import { transition } from "./Transitions.ts"

/**
 * The caller holds the installation write lock and sets its restore ticket in the same transaction.
 * Old dispatches cannot finish after this commits. Keep uncertain sends visible for owner review.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const freeze = Effect.fn("Restore.freeze")(function*(tx: Transaction, app: string, now: number) {
  const active = yield* tx.select().from(runs).where(and(
    eq(runs.app, app),
    isNotNull(runs.installationRevision),
    inLiterals(runs.status, nonTerminal.filter((status) => status !== "reconciling"))
  )).for("update")

  for (const row of active) {
    const step = yield* unfinished(tx, row)
    if (step) {
      // The provider key changes with the restore generation. Even a keyed send might already have landed.
      const unknown = step.mode === "deduplicated" || step.state === "started" && step.mode === "external"
      yield* pauseStep(tx, row, now, step.name, unknown ? "uncertain" : "cancelled")
      continue
    }

    if (row.status === "running" || row.status === "cancelling") {
      yield* tx.update(attempts).set({ finished: now, lease: null, outcome: "cancelled" }).where(
        and(eq(attempts.run, row.id), eq(attempts.generation, row.generation))
      )
    }
    yield* transition(tx, row, "restore", "application restored", { status: "cancelled", failure: null })
  }
})

/**
 * Apply the restored inventory inside the activation transaction after advancing the generation.
 * Keep Core's owner-defined and signed schedules, tombstones, prior deliveries and user pauses.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reconcile = Effect.fn("Restore.reconcile")(function*(
  tx: Transaction,
  app: string,
  now: number,
  owner: string,
  timers: ReadonlyArray<typeof Timer.Type>,
  blocked: ReadonlyArray<string> = []
) {
  const [{ uncertain }] = yield* tx.select({ uncertain: count() }).from(runs).where(
    and(eq(runs.app, app), eq(runs.status, "reconciling"))
  )
  const current = yield* tx.select().from(schedules).where(and(
    eq(schedules.app, app),
    isNotNull(schedules.installationRevision),
    eq(schedules.deleted, false)
  )).for("update")
  const desired = new Map<string, typeof Timer.Type | null>()
  for (const timer of timers) desired.set(timer.key, desired.has(timer.key) ? null : timer)

  for (const key of blocked) desired.set(key, null)

  let scheduled = 0
  let removed = 0
  let quarantined = 0

  const admit = Effect.fnUntraced(function*(timer: typeof Timer.Type) {
    return yield* timerOperation(tx, app, owner, timer.job, { _tag: "Register", timer }).pipe(
      Effect.as(true),
      Effect.catchTag(["JobError", "ScheduleError"], () => Effect.succeed(false))
    )
  })

  for (const row of current) {
    const matches = eq(schedules.id, row.id)
    const { stableKey } = row
    const dynamic = stableKey !== null && !row.declared
    if (dynamic) {
      const timer = row.owner === owner ? desired.get(stableKey) : undefined
      if (row.owner === owner) desired.delete(stableKey)

      if (timer === undefined) {
        if (row.nextAt === null) continue
        yield* tx.update(schedules).set({
          deleted: true,
          paused: true,
          nextAt: null,
          revision: row.revision + 1,
          skipReason: "Removed by restore"
        }).where(matches)
        removed++
        continue
      }

      // An idempotent Register rechecks current grants and the complete timer definition.
      // Never replace a newer edit, unpause an owner decision or rewind a consumed occurrence.
      if (row.paused || row.nextAt === null) continue
      if (!timer || !(yield* admit(timer))) {
        yield* tx.update(schedules).set({
          paused: true,
          revision: row.revision + 1,
          skipReason: "Review after restore"
        }).where(matches)
        quarantined++
        continue
      }
    }

    if (row.nextAt === null || row.paused) continue
    let nextAt: number | null = row.nextAt
    if (nextAt <= now) {
      nextAt = (yield* due({ ...row, misfire: "skip" }, nextAt, now)).nextAt
      yield* tx.update(schedules).set({
        nextAt,
        lastSkippedAt: row.nextAt,
        skipReason: "Missed during restore"
      }).where(matches)
    }
    if (dynamic && nextAt !== null) scheduled++
  }

  for (const timer of desired.values()) {
    if (timer && (yield* admit(timer))) scheduled++
    else quarantined++
  }

  return { scheduled, removed, uncertain, quarantined }
})
