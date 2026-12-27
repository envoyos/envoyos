/**
 * Approval decisions and external signals bound to exact run inputs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, isNull, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { authorize } from "./Authority.ts"
import { conflict, JobError } from "./Jobs.ts"
import { approvals, reports, type Run, runs } from "./Schema.ts"
import { locked, transition } from "./Transitions.ts"

/**
 * Only offline reconciliation can release a workflow held after a restore.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const recoveryHold = "RecoveryHold"

/**
 * The failure a run carries while it reconciles an uncertain outcome that arrived after the owner cancelled it. An
 * outcome found absent then ends the run instead of sending it again.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const cancelRequested = "CancelRequested"

/**
 * How long the owner has to answer an installed app's run, and how long an approved one may then wait for its worker.
 * The job's own timeout starts when the run starts.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const approvalWindow = 3600000

const action = (row: Run) =>
  sha256Base64Url(
    JSON.stringify([
      row.id,
      row.app,
      row.job,
      row.version,
      row.digest,
      row.principal,
      row.environment,
      row.binding,
      row.credential,
      row.bindingRevision,
      row.target,
      row.grant,
      "publish"
    ])
  )

/**
 * Records an expiring action digest for the owner of the locked run.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const request = Effect.fnUntraced(function*(tx: Transaction, row: Run) {
  const now = yield* Clock.currentTimeMillis

  yield* tx.insert(approvals).values({
    run: row.id,
    generation: row.generation,
    digest: action(row),
    approver: row.principal,
    expires: Math.min(now + (row.installationRevision === null ? 900000 : approvalWindow), row.deadline)
  })
})

/**
 * Whether the newest approval request for the run approved this exact action.
 * Execution is bounded by the run deadline and the attempt lease, not by the decision window.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const released = Effect.fnUntraced(function*(tx: Transaction, row: Run) {
  const [latest] = yield* tx.select().from(approvals)
    .where(eq(approvals.run, row.id))
    .orderBy(desc(approvals.generation))
    .limit(1)

  return latest !== undefined &&
    latest.decision === "approve" &&
    latest.decided !== null &&
    latest.approver === row.principal &&
    latest.digest === action(row) &&
    latest.generation < row.generation
})

/**
 * Whether `row` is the generation the owner's approval released, so it starts for the first time after its wait.
 *
 * @internal
 */
export const justReleased = Effect.fnUntraced(function*(tx: Transaction, row: Run) {
  if (row.generation === 1) return false

  const [approval] = yield* tx.select({ decision: approvals.decision }).from(approvals)
    .where(and(eq(approvals.run, row.id), eq(approvals.generation, row.generation - 1)))

  return approval?.decision === "approve"
})

/**
 * Lists open decisions or retrieves one decision belonging to the approver.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const list = Effect.fnUntraced(function*(actor: string, id?: string) {
  const db = yield* Database

  return yield* db.select({
    id: approvals.id,
    run: approvals.run,
    app: runs.app,
    job: runs.job,
    target: runs.target,
    // A run names either a slot binding or an application credential, so callers see one selection.
    binding: sql<string | null>`coalesce(${runs.binding}, ${runs.credential})`,
    digest: approvals.digest,
    expires: approvals.expires,
    decision: approvals.decision
  })
    .from(approvals).innerJoin(runs, eq(runs.id, approvals.run)).where(
      and(
        eq(approvals.approver, actor),
        id ? eq(approvals.id, id) : and(isNull(approvals.decision), eq(runs.status, "waiting_approval"))
      )
    ).orderBy(approvals.expires).limit(100)
})

/**
 * Applies one decision under a row lock and accepts identical replays.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const decide = Effect.fn("Approvals.decide")(
  function*(id: string, actor: string, proof: string, decision: "approve" | "reject") {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const [reference] = yield* tx.select({ run: approvals.run }).from(approvals).where(eq(approvals.id, id))
      if (!reference) return yield* new JobError({ reason: "Missing" })

      const row = yield* locked(tx, reference.run)
      const [pending] = yield* tx.select().from(approvals).where(eq(approvals.id, id)).for("update")
      if (!pending || pending.approver !== actor) return yield* new JobError({ reason: "Missing" })
      if (proof !== pending.digest || action(row) !== proof) return yield* new JobError({ reason: "Denied" })
      if (pending.decision === decision) return row
      if (pending.decision || row.status !== "waiting_approval" || pending.generation !== row.generation) {
        return yield* conflict
      }

      const now = yield* Clock.currentTimeMillis
      if (pending.expires <= now) return yield* new JobError({ reason: "Expired" })
      if (decision === "approve") yield* authorize(tx, row)

      yield* tx.update(approvals).set({ decision, decided: now }).where(eq(approvals.id, id))

      return yield* transition(
        tx,
        row,
        actor,
        decision,
        decision === "approve" ?
          {
            status: row.installationRevision === null ? "queued" : "waiting_capacity",
            generation: row.generation + 1,
            dispatched: null,
            due: now,
            ...(row.installationRevision !== null && { deadline: now + approvalWindow })
          } :
          { status: "cancelled", failure: "Rejected" }
      )
    }))
  }
)

/**
 * Resumes the expected generation after a signal or explicit outcome reconciliation.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const signal = Effect.fn("Runs.signal")(
  function*(id: RunId, actor: string, generation: number, kind: "continue" | "confirmed" | "absent") {
    const db = yield* Database

    return yield* db.transaction((tx) => Effect.gen(function*() {
      const row = yield* locked(tx, id)

      if (row.generation !== generation || row.failure === recoveryHold) return yield* conflict
      if (row.installationRevision !== null) return yield* conflict
      if (kind === "continue" ? row.status !== "waiting_signal" : row.status !== "reconciling") return yield* conflict

      yield* authorize(tx, row)

      const now = yield* Clock.currentTimeMillis
      if (kind === "confirmed") {
        // A confirmed report publishes as a normal completion does, and only under a decision that still holds.
        if (row.job === "report.generate") {
          if (!(yield* released(tx, row))) {
            return yield* transition(tx, row, actor, kind, { status: "failed", failure: "ExpiredApproval" })
          }

          yield* tx.update(reports).set({ published: now }).where(eq(reports.run, row.id))
        }

        return yield* transition(tx, row, actor, kind, {
          status: "completed",
          progress: 100,
          failure: null,
          output: { confirmed: true }
        })
      }

      if (row.failure === cancelRequested) {
        return yield* transition(tx, row, actor, kind, { status: "cancelled", failure: null })
      }
      if (now >= row.deadline) return yield* transition(tx, row, actor, kind, { status: "timed_out" })

      return yield* transition(tx, row, actor, kind, {
        status: "queued",
        generation: generation + 1,
        dispatched: null,
        due: now
      })
    }))
  }
)
