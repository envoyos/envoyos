/**
 * Closes the current attempt of an installed-app run and moves the run to its next status.
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { and, eq } from "drizzle-orm"
import { Effect, Random, type Schema } from "effect"

import { conflict } from "../Jobs.ts"
import { pauseStep, unfinished } from "../Journal.ts"
import { attempts, type Run, steps } from "../Schema.ts"
import { transition } from "../Transitions.ts"

/**
 * Settles the current attempt. An output completes the run. Otherwise it retries with backoff while attempts and the
 * deadline allow, and fails or times out after that. A failed run keeps the job's `message` for its caller. An external or deduplicated step that already started pauses
 * the run as uncertain instead.
 * @internal
 */
export const finish = Effect.fnUntraced(
  function*(
    tx: Transaction,
    row: Run,
    now: number,
    reason: string,
    attemptLimit: number,
    output?: Schema.Json,
    message?: string
  ) {
    const pending = yield* unfinished(tx, row)
    if (pending && output !== undefined) return yield* conflict
    if (pending?.state === "started" && pending.mode === "external") {
      return yield* pauseStep(tx, row, now, pending.name, "uncertain")
    }

    const failures = row.failures + 1
    const retryAt = now + Math.min(300000, 5000 * 2 ** row.failures) + (yield* Random.nextIntBetween(0, 1000))
    const status = row.status === "cancelling" ? "cancelled" : now >= row.deadline ?
      "timed_out" :
      output !== undefined ?
      "completed" :
      failures < attemptLimit && retryAt < row.deadline
      ? "retrying"
      : "failed"

    if (pending && !(status === "retrying" && pending.state === "delayed")) {
      if (pending.mode === "deduplicated" && pending.state === "started" && status !== "retrying") {
        return yield* pauseStep(tx, row, now, pending.name, "uncertain")
      }

      yield* tx.update(steps).set({
        state: status === "retrying" ? "retryable" : status === "cancelled" ? "cancelled" : "refused",
        due: status === "retrying" ? retryAt : null,
        updated: now
      }).where(and(eq(steps.run, row.id), eq(steps.name, pending.name)))
    }

    yield* tx.update(attempts).set({ finished: now, lease: null, outcome: status }).where(
      and(eq(attempts.run, row.id), eq(attempts.generation, row.generation))
    )

    yield* transition(tx, row, "worker", reason, {
      status,
      ...(status === "completed"
        ? { output, progress: 100, failure: null, failureMessage: null }
        : status === "cancelled"
        ? { failure: null, failureMessage: null }
        : { failure: reason, failureMessage: status === "failed" ? message ?? null : null, failures }),
      ...(status === "retrying" && { generation: row.generation + 1, due: retryAt })
    })
  }
)
