/**
 * Leased workflow steps. Callers lock the run before advancing the journal.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import type { Transaction } from "@envoyos/database/Database"
import type { RunId } from "@envoyos/sdk/Identifiers"
import type { JournalAction, JournalReply } from "@envoyos/sdk/Jobs"
import { and, count, eq, ne } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { isDeepStrictEqual } from "node:util"

import { conflict, invalid } from "./Jobs.ts"
import { attempts, type Run, runs, steps } from "./Schema.ts"
import { locked, transition } from "./Transitions.ts"

export { inspectJournal, resolveJournal } from "./Reconciliation.ts"

const suspended = { _tag: "Suspended" } as const
const recorded = (result: Schema.Json) => ({ _tag: "Recorded", result } as const)

const pending = (id: RunId) => and(eq(steps.run, id), ne(steps.state, "completed"))

/**
 * The first step of a journaled run that has not completed, if any.
 * @internal
 */
export const unfinished = Effect.fnUntraced(function*(tx: Transaction, row: Run) {
  if (!row.journaled) return
  const [step] = yield* tx.select().from(steps).where(pending(row.id)).limit(1)
  return step
})

/**
 * Records a step's state, closes the current attempt and moves the run to the status that state implies.
 * @internal
 */
export const pauseStep = Effect.fnUntraced(
  function*(
    tx: Transaction,
    row: Run,
    now: number,
    name: string,
    state: "uncertain" | "delayed" | "refused" | "cancelled" | "retryable",
    due: number | null = null
  ) {
    const status = state === "uncertain" ? "reconciling" : state === "refused" ?
      "failed" :
      state === "cancelled"
      ? "cancelled"
      : "retrying"
    const reason = state === "uncertain" ? "EffectUncertain" : state === "refused" ?
      "StepRefused" :
      state === "retryable"
      ? "StepRetry"
      : null

    yield* tx.update(steps).set({ state, updated: now, due }).where(and(eq(steps.run, row.id), eq(steps.name, name)))
    yield* tx.update(attempts).set({ finished: now, lease: null, outcome: status }).where(
      and(eq(attempts.run, row.id), eq(attempts.generation, row.generation))
    )
    yield* transition(tx, row, "worker", state, {
      status,
      failure: reason,
      ...(due !== null && { due, generation: row.generation + 1 }),
      ...(state === "retryable" && { failures: row.failures + 1 })
    })

    return suspended
  }
)

/**
 * Records one journal action of a running run and returns the recorded result or a suspension. A retryable stop
 * retries while `budget` attempts and the deadline allow. Call it only after dispatch authenticated the worker and
 * locked its live generation.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const advance = Effect.fnUntraced(function*(
  tx: Transaction,
  id: RunId,
  action: typeof JournalAction.Type,
  budget: number
) {
  const row = yield* locked(tx, id)
  const now = yield* Clock.currentTimeMillis
  const match = and(eq(steps.run, id), eq(steps.name, action.name))
  const [prior] = yield* tx.select().from(steps).where(match)

  if (action._tag === "Commit" || action._tag === "Stop") {
    if (!prior || prior.generation !== row.generation) return yield* conflict

    if (action._tag === "Commit") {
      if (prior.state === "completed" && isDeepStrictEqual(prior.result, action.result)) return recorded(action.result)
      if (prior.state !== "started") return yield* conflict
      if (
        Buffer.byteLength(JSON.stringify(action.result)) > 4096 || prior.mode === "external" && action.result !== null
      ) {
        return yield* invalid
      }

      yield* tx.update(steps).set({ state: "completed", updated: now, result: action.result }).where(match)
      return recorded(action.result)
    }

    if (prior.state !== "started") return yield* conflict
    if (action.reason !== "retryable") return yield* pauseStep(tx, row, now, prior.name, action.reason)

    const retry = now + Math.min(300000, 5000 * 2 ** row.failures)
    return row.failures + 1 < budget && retry < row.deadline
      ? yield* pauseStep(tx, row, now, prior.name, "retryable", retry)
      : yield* pauseStep(tx, row, now, prior.name, "refused")
  }

  const mode = action._tag === "Delay" ? "delay" : action.mode
  const digest = action._tag === "Delay" ? String(action.until) : action.digest
  if (prior) {
    if (prior.mode !== mode || prior.digest !== digest) return yield* conflict
    if (prior.state === "completed") return recorded(yield* Schema.decodeUnknownEffect(Schema.Json)(prior.result))
    if (prior.state === "delayed" && action._tag === "Delay" && now >= action.until) {
      yield* tx.update(steps).set({ state: "completed", updated: now, due: null }).where(match)
      return recorded(null)
    }
    // A worker that lost the Execute reply begins again in the same generation. The key is the same either way.
    const replayed = action._tag === "Begin" && prior.state === "started" && prior.generation === row.generation

    if (!replayed) {
      if (prior.state !== "retryable" || prior.generation === row.generation) return yield* conflict

      yield* tx.update(steps).set({
        state: "started",
        generation: row.generation,
        attempts: prior.attempts + 1,
        updated: now,
        due: null
      }).where(match)
    }
  } else {
    if (yield* unfinished(tx, row)) return yield* conflict

    const [{ total }] = yield* tx.select({ total: count() }).from(steps).where(eq(steps.run, id))
    if (total >= 512 || action._tag === "Delay" && action.until >= row.deadline) return yield* invalid
    if (!row.journaled) yield* tx.update(runs).set({ journaled: true }).where(eq(runs.id, id))

    yield* tx.insert(steps).values({
      run: id,
      name: action.name,
      mode,
      digest,
      updated: now,
      attempts: 1,
      generation: row.generation,
      state: action._tag === "Delay" && action.until <= now ? "completed" : "started"
    })

    if (action._tag === "Delay") {
      if (action.until <= now) return recorded(null)
      return yield* pauseStep(tx, row, now, action.name, "delayed", action.until)
    }
  }

  // A lease change must not change the provider's deduplication key.
  const key = sha256Base64Url(JSON.stringify([row.app, id, row.restoreGeneration, row.version, action.name, digest]))
  return { _tag: "Execute", key } satisfies typeof JournalReply.Type
})
