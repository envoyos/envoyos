/**
 * Leased execution of replay-safe image checksums on paired machines.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { RequestContext } from "@envoyos/identity/Contract"
import { Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { lookup } from "@envoyos/storage/Objects"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { and, count, eq, gt, inArray, isNull, lte, min, or, sql } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { appCapacity, dispatchOrder } from "./DispatchPolicy.ts"
import { definition, imageInput } from "./Jobs.ts"
import { eligible, leaseMs } from "./machines/Access.ts"
import { machines } from "./machines/Schema.ts"
import { attempts, type Run, runs } from "./Schema.ts"
import { transition } from "./Transitions.ts"

export { configure, drain, heartbeat, inspect, list, revoke, status } from "./machines/Access.ts"

// A const assertion keeps the literal type when the name is returned as a job field.
const checksum = "image.checksum" as const
const held: Array<Run["status"]> = ["running", "cancelling"]
const validInput = Schema.is(imageInput)
const match = (run: Run) => and(eq(attempts.run, run.id), eq(attempts.generation, run.generation))

const object = Effect.fnUntraced(function*(tx: Transaction, run: Run, now: number) {
  // Platform work owns no files.
  if (!validInput(run.input) || run.principal === "system") return

  const file = yield* lookup(tx, { app: run.app, owner: run.principal }, run.input.objectId, now)
  if (file?.mediaType.startsWith("image/")) return file
})

/**
 * Claims one eligible run under both the device and shared execution limits.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const claim = Effect.fn("Machines.claim")(function*(token: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const worker = yield* eligible(token)
  if (worker.draining || !worker.capacity) return null

  const [busy] = yield* tx.select({ total: count() }).from(attempts).where(and(
    eq(attempts.machine, worker.id),
    isNull(attempts.finished),
    gt(attempts.lease, now)
  ))
  if (busy.total >= worker.capacity) return null

  const limit = definition(checksum)
  if (!limit) return null

  yield* tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('workspace.paired',0))`)

  const group = yield* tx.select({ app: runs.app }).from(runs).where(and(
    eq(runs.job, checksum),
    inLiterals(runs.status, held)
  ))
  if (group.length >= limit.concurrency || group.filter((row) => row.app === worker.app).length >= appCapacity) {
    return null
  }

  const [run] = yield* tx.select().from(runs).where(and(
    eq(runs.app, worker.app),
    eq(runs.principal, worker.owner),
    eq(runs.environment, "private"),
    eq(runs.job, checksum),
    eq(runs.version, 1),
    inLiterals(runs.status, ["waiting_capacity"]),
    lte(runs.due, now),
    gt(runs.deadline, now)
  )).orderBy(...dispatchOrder).limit(1).for("update", {
    skipLocked: true
  })
  if (!run) return null

  const file = yield* object(tx, run, now)
  if (!file) {
    yield* transition(tx, run, worker.id, "Image unavailable", { status: "failed", failure: "ImageUnavailable" })
    return null
  }

  const provider = yield* StorageProvider
  const url = yield* provider.signRead(file.location, file.key, file.name)
  const identity = { run: run.id, generation: run.generation }

  yield* tx.insert(attempts).values({
    ...identity,
    machine: worker.id,
    started: now,
    lease: Math.min(run.deadline, now + leaseMs)
  })
  yield* transition(tx, run, worker.id, "Machine claimed image", { status: "running" })

  return { ...identity, job: checksum, bytes: file.bytes, url }
})

type Lease = { readonly run: RunId; readonly generation: number }

// A machine without approved capacity, or one presenting a lease it no longer holds, has no authority over the run.
const active = Effect.fnUntraced(function*(token: string, input: Lease) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const worker = yield* eligible(token)
  if (!worker.capacity) return yield* new Unauthorized()

  const [run] = yield* tx.select().from(runs).where(and(
    eq(runs.id, input.run),
    eq(runs.generation, input.generation),
    eq(runs.job, checksum),
    eq(runs.app, worker.app),
    eq(runs.principal, worker.owner),
    eq(runs.environment, "private"),
    inArray(runs.status, ["running", "cancelling"]),
    gt(runs.deadline, now)
  )).for("update")
  if (!run) return yield* new Unauthorized()

  const [attempt] = yield* tx.select().from(attempts).where(and(
    match(run),
    eq(attempts.machine, worker.id),
    gt(attempts.lease, now),
    isNull(attempts.finished)
  ))
  if (!attempt) return yield* new Unauthorized()

  return { run, machine: worker.id }
})

/**
 * Renews the current attempt without allowing older progress to move the run backwards.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const progress = Effect.fn("Machines.progress")(
  function*(token: string, input: Lease & { percent: number }) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext

    const { run, machine } = yield* active(token, input)

    // The worker stops on Unauthorized, which is how it learns the owner cancelled the run.
    if (run.status === "cancelling") return yield* new Unauthorized()
    if (!Number.isInteger(input.percent) || input.percent < 0 || input.percent > 99) return yield* new Invalid()

    yield* tx.update(attempts).set({ lease: Math.min(run.deadline, now + leaseMs) }).where(match(run))
    if (input.percent > run.progress) {
      yield* transition(tx, run, machine, "Hashing image", { progress: input.percent })
    }

    return { run: run.id }
  }
)

const finish = Effect.fnUntraced(
  function*(
    tx: Transaction,
    run: Run,
    machine: string,
    now: number,
    outcome: "completed" | "expired" | "failed" | "mismatch" | "unavailable",
    sha256?: string
  ) {
    const cancelled = run.status === "cancelling"
    const overdue = now >= run.deadline

    yield* tx.update(attempts).set({
      finished: now,
      lease: null,
      outcome: cancelled ? "cancelled" : overdue ? "timed_out" : outcome
    }).where(match(run))

    if (cancelled || overdue) {
      return yield* transition(tx, run, machine, "Lease closed", { status: cancelled ? "cancelled" : "timed_out" })
    }

    if (outcome === "completed" && sha256) {
      return yield* transition(tx, run, machine, "Checksum verified", {
        status: "completed",
        output: { sha256 },
        progress: 100,
        failure: null
      })
    }

    const failures = run.failures + 1
    if (
      failures >= (definition(checksum, run.version)?.attempts ?? 1) || outcome === "mismatch" ||
      outcome === "unavailable"
    ) {
      return yield* transition(tx, run, machine, "Checksum failed", { status: "failed", failures, failure: outcome })
    }

    return yield* transition(tx, run, machine, "Retry checksum on eligible machine", {
      status: "waiting_capacity",
      generation: run.generation + 1,
      failures,
      due: now + (outcome === "expired" ? 0 : 5000 * failures)
    })
  }
)

/**
 * Checks the digest against current object metadata before accepting a result.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const complete = Effect.fn("Machines.complete")(
  function*(token: string, input: Lease & { sha256: string }) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext

    const { run, machine } = yield* active(token, input)
    const file = yield* object(tx, run, now)
    const outcome = !file ? "unavailable" : file.sha256 === input.sha256 ? "completed" : "mismatch"

    yield* finish(tx, run, machine, now, outcome, input.sha256)

    return { run: run.id }
  }
)

/**
 * Closes a failed attempt and retries within the remaining budget.
 *
 * @stability unstable
 * @category execution
 * @since 0.0.1
 */
export const fail = Effect.fn("Machines.fail")(function*(token: string, input: Lease) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const { run, machine } = yield* active(token, input)

  yield* finish(tx, run, machine, now, "failed")

  return { run: run.id }
})

/**
 * Clears expired capacity, reoffers expired attempts and closes work past its deadline.
 *
 * @stability unstable
 * @category recovery
 * @since 0.0.1
 */
export const expire = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  const full = yield* db.transaction((tx) => Effect.gen(function*() {
    // The zero-capacity transition emits one offline hint while preserving the last heartbeat.
    yield* tx.update(machines).set({ advertised: 0 }).where(and(
      gt(machines.advertised, 0),
      lte(machines.heartbeat, now - leaseMs)
    ))

    const rows = yield* tx.select({ run: runs, machine: attempts.machine }).from(runs)
      .innerJoin(attempts, and(eq(runs.id, attempts.run), eq(runs.generation, attempts.generation)))
      .where(
        and(
          eq(runs.job, checksum),
          inLiterals(runs.status, held),
          isNull(attempts.finished),
          or(lte(attempts.lease, now), lte(runs.deadline, now))
        )
      )
      .limit(50).for("update", { of: runs, skipLocked: true })

    for (const { run, machine } of rows) {
      // A renewal can commit between the join snapshot and the run lock.
      const [attempt] = yield* tx.select().from(attempts).where(match(run))
      if (attempt.lease !== null && attempt.lease <= now && attempt.finished === null) {
        yield* finish(tx, run, machine, now, "expired")
      }
    }

    const waiting = yield* tx.select().from(runs).where(and(
      eq(runs.job, checksum),
      inLiterals(runs.status, ["waiting_capacity"]),
      lte(runs.deadline, now)
    )).limit(50).for("update", { skipLocked: true })

    for (const run of waiting) {
      yield* transition(tx, run, "scheduler", "Machine deadline expired", { status: "timed_out" })
    }

    return rows.length === 50 || waiting.length === 50
  }))

  if (full) return Scheduler.Outcome.Worked()

  // The same predicates as above without the time bound: the earliest lease, deadline or heartbeat to expire.
  const [open] = yield* db.select({ lease: min(attempts.lease), deadline: min(runs.deadline) }).from(runs)
    .innerJoin(attempts, and(eq(runs.id, attempts.run), eq(runs.generation, attempts.generation)))
    .where(and(eq(runs.job, checksum), inLiterals(runs.status, held), isNull(attempts.finished)))
  const [queued] = yield* db.select({ deadline: min(runs.deadline) }).from(runs)
    .where(and(eq(runs.job, checksum), inLiterals(runs.status, ["waiting_capacity"])))
  const [advertised] = yield* db.select({ heartbeat: min(machines.heartbeat) }).from(machines)
    .where(gt(machines.advertised, 0))

  return Scheduler.idleUntil(
    open.lease,
    open.deadline,
    queued.deadline,
    advertised.heartbeat === null ? null : advertised.heartbeat + leaseMs
  )
})
