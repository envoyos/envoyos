/**
 * Shared mutation rules for local and paired execution.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import type { RunId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { conflict, JobError } from "./Jobs.ts"
import { history, reports, type Run, runs } from "./Schema.ts"

/**
 * Final states that release capacity and prevent resumption.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const terminal: Array<Run["status"]> = ["completed", "failed", "cancelled", "timed_out"]

/**
 * Locks a run for a state change or reports that its ID is missing.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const locked = Effect.fnUntraced(function*(tx: Transaction, id: RunId) {
  const [row] = yield* tx.select().from(runs).where(eq(runs.id, id)).for("update")
  if (!row) return yield* new JobError({ reason: "Missing" })
  return row
})

type RunChange = Partial<
  Pick<
    Run,
    "status" | "progress" | "generation" | "failure" | "failures" | "output" | "checkpoint" | "due" | "dispatched"
  >
>

/**
 * Updates a locked run and appends the corresponding history entry under a sequence guard.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const transition = Effect.fnUntraced(
  function*(
    tx: Transaction,
    run: Run,
    actor: string,
    detail: string,
    patch: RunChange
  ) {
    const now = yield* Clock.currentTimeMillis
    const status = patch.status ?? run.status
    const withdrawn = run.job === "report.generate" && terminal.includes(status) && status !== "completed" &&
      !!run.checkpoint
    const sequence = run.sequence + 1
    const [row] = yield* tx.update(runs).set({ ...patch, sequence: withdrawn ? sequence + 1 : sequence, updated: now })
      .where(
        and(eq(runs.id, run.id), eq(runs.sequence, run.sequence))
      ).returning()
    if (!row) return yield* conflict

    const event = { run: row.id, at: now, actor, state: row.status, progress: row.progress }
    const changes = [{ ...event, sequence, detail }]
    if (withdrawn) {
      yield* tx.update(reports).set({ compensated: now }).where(eq(reports.run, row.id))
      changes.push({ ...event, sequence: row.sequence, detail: "draft withdrawn" })
    }
    yield* tx.insert(history).values(changes)
    return row
  }
)
