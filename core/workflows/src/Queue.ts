/**
 * Priority ordering, capacity reservation and dispatch recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { and, eq, gt, inArray, isNull, lt, lte, min, ne, notInArray, or, sql } from "drizzle-orm"
import { Clock, Effect, Metric } from "effect"

import { appCapacity, dispatchOrder } from "./DispatchPolicy.ts"
import { dispatch } from "./Engine.ts"
import { definition } from "./Jobs.ts"
import { approvals, type Run, runs, terminal } from "./Schema.ts"
import { transition } from "./Transitions.ts"

const claimed: Array<Run["status"]> = ["running", "dispatching", "cancelling"]

/**
 * Reserves due runs within group and app budgets and recovers unacknowledged reservations.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const reserve = Effect.fn("Queue.reserve")(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  return yield* db.transaction((tx) => Effect.gen(function*() {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('workspace.dispatch',0))`)
    const pending = yield* tx.select().from(runs).where(
      and(isNull(runs.installationRevision), ne(runs.job, "image.checksum"), inArray(runs.status, claimed))
    )
    // A single blocked workload must not occupy the entire candidate page.
    const eligible = tx.select({
      id: runs.id,
      rank: sql<number>`row_number() over (partition by ${runs.app}, ${runs.job} order by ${
        dispatchOrder[0]
      },${runs.id})`.as("rank")
    }).from(runs).where(
      and(
        isNull(runs.installationRevision),
        inArray(runs.app, ["system", ...apps]),
        inArray(runs.status, ["queued", "retrying"]),
        lte(runs.due, now),
        gt(runs.deadline, now)
      )
    )
      .as("eligible")

    const ready = yield* tx.select().from(runs)
      .where(inArray(runs.id, tx.select({ id: eligible.id }).from(eligible).where(lte(eligible.rank, appCapacity))))
      .orderBy(...dispatchOrder).for("update", {
        skipLocked: true
      })
    yield* Metric.update(Metric.gauge("platform_workflow_ready_sample"), ready.length)
    const offered = pending.filter((row) => row.status === "dispatching" && !row.dispatched)
    for (const row of ready) {
      const item = definition(row.job, row.version)
      if (!item || item.group === "paired") continue
      if (
        pending.filter((other) => definition(other.job, other.version)?.group === item.group).length >= item.concurrency
      ) continue
      if (pending.filter((other) => other.app === row.app).length >= appCapacity) continue
      const next = yield* transition(tx, row, "scheduler", "reserved", { status: "dispatching" })
      pending.push(next)
      offered.push(next)
    }
    return offered
  }))
})

/**
 * Submits each reserved generation to the engine and records its execution ID.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const deliver = Effect.fn("Queue.deliver")(function*(apps: ReadonlyArray<string>) {
  const db = yield* Database
  const batch = yield* reserve(apps)
  yield* Effect.forEach(batch, (row) => Effect.gen(function*() {
    const execution = yield* dispatch(row.id, row.generation)
    yield* db.update(runs).set({ dispatched: execution }).where(
      and(eq(runs.id, row.id), eq(runs.generation, row.generation), isNull(runs.dispatched))
    )
  }), { concurrency: 4, discard: true })

  if (batch.length) return Scheduler.Outcome.Worked()

  // A due run left over waits for capacity, and the scheduler rechecks it shortly.
  const now = yield* Clock.currentTimeMillis
  const [ready] = yield* db.select({ due: min(runs.due) }).from(runs).where(and(
    isNull(runs.installationRevision),
    inArray(runs.app, ["system", ...apps]),
    sql`${runs.status} in ('queued', 'retrying')`,
    gt(runs.deadline, now)
  ))

  return Scheduler.idleUntil(ready.due)
})

/**
 * Expires overdue waits and fences reservations that workers never claimed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const sweep = Effect.fn("Queue.sweep")(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const full = yield* db.transaction((tx) => Effect.gen(function*() {
    const rows = yield* tx.select({ row: runs }).from(runs).leftJoin(
      approvals,
      and(eq(approvals.run, runs.id), eq(approvals.generation, runs.generation))
    )
      .where(
        and(
          ne(runs.job, "image.checksum"),
          notInArray(runs.status, [...terminal, "running", "cancelling", "reconciling"]),
          or(
            lte(runs.deadline, now),
            and(eq(runs.status, "dispatching"), lt(runs.updated, now - 60000)),
            and(eq(runs.status, "waiting_approval"), lte(approvals.expires, now))
          )
        )
      ).limit(100).for("update", { of: runs, skipLocked: true })
    for (const { row } of rows) {
      if (row.status === "dispatching" && row.deadline > now) {
        yield* transition(tx, row, "scheduler", "dispatch unclaimed", {
          status: "queued",
          generation: row.generation + 1,
          dispatched: null,
          due: now
        })
      } else yield* transition(tx, row, "scheduler", "expired", { status: "timed_out" })
    }

    return rows.length === 100
  }))
  if (full) return Scheduler.Outcome.Worked()

  // The same candidates without the time bound: the earliest deadline, unclaimed reservation or approval expiry.
  const [waiting] = yield* db.select({
    deadline: min(runs.deadline),
    unclaimed: sql<number | null>`min(${runs.updated}) filter (where ${runs.status} = 'dispatching')`.mapWith(Number),
    approval: sql<number | null>`min(${approvals.expires}) filter (where ${runs.status} = 'waiting_approval')`
      .mapWith(Number)
  }).from(runs).leftJoin(approvals, and(eq(approvals.run, runs.id), eq(approvals.generation, runs.generation)))
    .where(and(
      ne(runs.job, "image.checksum"),
      sql`${runs.status} in ('queued', 'dispatching', 'waiting_capacity', 'waiting_signal', 'waiting_approval', 'retrying')`
    ))

  return Scheduler.idleUntil(
    waiting.deadline,
    waiting.unclaimed === null ? null : waiting.unclaimed + 60000,
    waiting.approval
  )
})
