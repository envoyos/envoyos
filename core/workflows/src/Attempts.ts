/**
 * Execution leases, checkpoints and recovery.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import * as Strikes from "@envoyos/database/Strikes"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNull, lte, min, ne } from "drizzle-orm"
import { Clock, Effect, Metric, Random, Result } from "effect"

import { cancelRequested, released, request } from "./Approvals.ts"
import { authorize } from "./Authority.ts"
import { definition, JobError } from "./Jobs.ts"
import { attempts, reports, type Run, runs } from "./Schema.ts"
import { locked, quarantine, transition } from "./Transitions.ts"

/**
 * A step result that determines whether to wait, retry, reconcile or finish.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Outcome =
  | { kind: "complete"; output: unknown }
  | { kind: "approval"; checkpoint: unknown }
  | { kind: "wait" }
  | { kind: "batch"; checkpoint: unknown }
  | { kind: "failure"; reason: string; temporary: boolean }
  | { kind: "uncertain" }

const permitted = Effect.fnUntraced(function*(tx: Transaction, row: Run, apps: ReadonlyArray<string>) {
  if (row.app !== "system" && !apps.includes(row.app)) return false

  return yield* authorize(tx, row).pipe(
    Effect.as(true),
    Effect.catchIf((e) => e instanceof JobError, () => Effect.succeed(false))
  )
})

/**
 * Claims a reserved generation only after checking active access and deadlines.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const begin = Effect.fn("Attempts.begin")(
  function*(id: RunId, generation: number, runner: string, apps: ReadonlyArray<string>) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const row = yield* locked(tx, id)
      if (row.generation !== generation || row.status !== "dispatching") return

      const now = yield* Clock.currentTimeMillis
      if (now >= row.deadline) {
        yield* transition(tx, row, runner, "deadline expired", { status: "timed_out" })
        return
      }

      if (
        !(yield* permitted(tx, row, apps)) ||
        (row.job === "report.generate" && row.checkpoint && !(yield* released(tx, row)))
      ) {
        yield* transition(tx, row, runner, "authorization changed", {
          status: "failed",
          failure: "AuthorizationChanged"
        })
        return
      }

      yield* tx.insert(attempts).values({ run: id, generation, machine: runner, started: now, lease: now + 60000 })
      yield* Metric.update(Metric.counter("platform_workflow_attempts"), 1)
      yield* Metric.update(Metric.gauge("platform_workflow_last_queue_ms"), Math.max(0, now - row.due))

      return yield* transition(tx, row, runner, "started", { status: "running" })
    }))
  }
)

const failed = Effect.fnUntraced(
  function*(tx: Transaction, row: Run, actor: string, reason: string, temporary: boolean, now: number) {
    const failures = row.failures + 1
    const delay = Math.min(300000, 5000 * 2 ** (failures - 1)) + (yield* Random.nextIntBetween(0, 1000))
    if (!temporary || failures >= (definition(row.job, row.version)?.attempts ?? 1) || now + delay >= row.deadline) {
      return yield* transition(tx, row, actor, reason, { status: "failed", failure: reason, failures })
    }

    yield* Metric.update(Metric.counter("platform_workflow_retries"), 1)

    return yield* transition(tx, row, actor, reason, {
      status: "retrying",
      due: now + delay,
      generation: row.generation + 1,
      dispatched: null,
      failures,
      failure: reason
    })
  }
)

const close = Effect.fnUntraced(
  function*(tx: Transaction, row: Run, actor: string, result: Outcome, apps: ReadonlyArray<string>, now: number) {
    // The effect may have happened, so even a cancelled run reconciles first. The cancel holds if it did not.
    if (result.kind === "uncertain") {
      return yield* transition(tx, row, actor, "check provider outcome", {
        status: "reconciling",
        ...row.status === "cancelling" && { failure: cancelRequested }
      })
    }

    if (row.status === "cancelling") return yield* transition(tx, row, actor, "stopped", { status: "cancelled" })
    if (now >= row.deadline) return yield* transition(tx, row, actor, "deadline expired", { status: "timed_out" })
    if (!(yield* permitted(tx, row, apps))) return yield* failed(tx, row, actor, "AuthorizationChanged", false, now)

    switch (result.kind) {
      case "failure":
        return yield* failed(tx, row, actor, result.reason, result.temporary, now)
      case "approval": {
        if (!row.target) return yield* failed(tx, row, actor, "MissingTarget", false, now)

        yield* tx.insert(reports).values({ run: row.id, resource: row.target })
        yield* request(tx, row)

        return yield* transition(tx, row, actor, "draft uploaded", {
          status: "waiting_approval",
          progress: 50,
          checkpoint: result.checkpoint
        })
      }
      case "wait":
        return yield* transition(tx, row, actor, "signal required", {
          status: "waiting_signal",
          progress: 50,
          checkpoint: { waiting: true }
        })
      case "batch":
        return yield* transition(tx, row, actor, "batch saved", {
          status: "queued",
          progress: Math.min(99, row.progress + 1),
          generation: row.generation + 1,
          dispatched: null,
          due: now,
          checkpoint: result.checkpoint
        })
      case "complete": {
        if (row.job === "report.generate") {
          if (!(yield* released(tx, row))) return yield* failed(tx, row, actor, "ExpiredApproval", false, now)

          yield* tx.update(reports).set({ published: now }).where(eq(reports.run, row.id))
        }

        return yield* transition(tx, row, actor, "completed", {
          status: "completed",
          failure: null,
          progress: 100,
          output: result.output
        })
      }
    }
  }
)

/**
 * Commits a matching attempt result and ignores stale completions.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const finish = Effect.fn("Attempts.finish")(
  function*(id: RunId, generation: number, result: Outcome, apps: ReadonlyArray<string>, expired = false) {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const row = yield* locked(tx, id)
      if (row.generation !== generation || !["running", "cancelling"].includes(row.status)) return

      const now = yield* Clock.currentTimeMillis
      const [attempt] = yield* tx.select().from(attempts).where(
        and(eq(attempts.run, id), eq(attempts.generation, generation), isNull(attempts.finished))
      ).for("update")
      if (!attempt || (expired && (attempt.lease ?? 0) > now)) return

      const updated = yield* close(tx, row, attempt.machine, result, apps, now)
      yield* tx.update(attempts).set({ finished: now, outcome: updated.status, lease: null }).where(
        and(eq(attempts.run, id), eq(attempts.generation, generation))
      )
      yield* Metric.update(Metric.gauge("platform_workflow_last_attempt_ms"), now - attempt.started)
      yield* Effect.logInfo("workflow attempt").pipe(
        Effect.annotateLogs({
          run: id,
          job: row.job,
          app: row.app,
          generation,
          outcome: updated.status,
          durationMs: now - attempt.started
        })
      )

      return updated
    }))
  }
)

// A local attempt is current while its generation matches the run and the run still holds it.
const held: Array<Run["status"]> = ["running", "cancelling"]

const current = and(
  eq(attempts.run, runs.id),
  eq(attempts.generation, runs.generation),
  isNull(runs.installationRevision),
  isNull(attempts.finished),
  inLiterals(runs.status, held)
)

const recoverBatch = Effect.fnUntraced(function*(strikes: Strikes.Strikes, apps: ReadonlyArray<string>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  // Machine checksums expire through their own pass.
  const expired = yield* db.select({ id: runs.id, generation: attempts.generation }).from(attempts)
    .innerJoin(runs, current)
    .where(and(lte(attempts.lease, now), ne(runs.job, "image.checksum")))
    .limit(100)
  const generations = new Map(expired.map((row) => [row.id, row.generation]))

  yield* Strikes.each(
    strikes,
    "Workflows.recover failed",
    expired.map(({ id }) => id),
    (id) =>
      finish(id, generations.get(id) ?? 0, { kind: "failure", reason: "LeaseExpired", temporary: true }, apps, true),
    quarantine
  )

  if (expired.length === 100) return Scheduler.Outcome.Worked()

  const [open] = yield* db.select({ lease: min(attempts.lease) }).from(attempts).innerJoin(runs, current)
    .where(ne(runs.job, "image.checksum"))

  return Scheduler.idleUntil(open.lease)
})

/**
 * Closes abandoned local attempts and applies the retry budget. Only the attempt of the run's current generation
 * counts. Each attempt closes in its own transaction, and a run that fails 3 passes in a row moves to `reconciling`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const recover = (apps: ReadonlyArray<string>) => recoverBatch(Strikes.make(3), apps)

/**
 * Bounds a step by its deadline and records its outcome.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const perform = Effect.fnUntraced(
  function*(row: Run, apps: ReadonlyArray<string>, work: Effect.Effect<Outcome, unknown, Database>) {
    const time = Math.max(1, Math.min(45000, row.deadline - (yield* Clock.currentTimeMillis)))
    const result = yield* work.pipe(Effect.timeout(time), Effect.result)
    const outcome: Outcome = Result.isSuccess(result)
      ? result.success
      : { kind: "failure", reason: "TemporaryFailure", temporary: true }

    yield* finish(row.id, row.generation, outcome, apps)
  }
)
