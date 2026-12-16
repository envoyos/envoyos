/**
 * Bounded maintenance of terminal execution details.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, exists, inArray, lt, notInArray } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { invalid } from "./Jobs.ts"
import { attempts, history, runs, steps } from "./Schema.ts"
import { terminal } from "./Transitions.ts"

/**
 * Previews or prunes up to 100 old terminal histories. Keeps final outcomes,
 * replay keys and approval decisions so cleanup cannot re-enable an action.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const prune = Effect.fn("Retention.prune")(function*(days: number, apply: boolean) {
  if (!Number.isInteger(days) || days < 1 || days > 3650) return yield* invalid
  const db = yield* Database
  const before = (yield* Clock.currentTimeMillis) - days * 86400000

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const ids = yield* tx.select({ id: runs.id }).from(runs).where(and(
      inArray(runs.status, terminal),
      lt(runs.updated, before),
      exists(
        tx.select({ run: history.run }).from(history).where(
          and(eq(history.run, runs.id), notInArray(history.state, terminal))
        )
      )
    )).orderBy(runs.updated, runs.id).limit(100).for("update", { skipLocked: true })
    const batch = ids.map((row) => row.id)
    if (apply && batch.length) {
      yield* tx.delete(steps).where(inArray(steps.run, batch))
      yield* tx.delete(attempts).where(inArray(attempts.run, batch))
      yield* tx.delete(history).where(and(inArray(history.run, batch), notInArray(history.state, terminal)))
    }
    return { before, apply, runs: batch }
  }))
})

/**
 * Expire terminal step content after 30 days. Leave the run, replay key and journal flag
 * intact so a future duplicate cannot repeat an effect. Paused work has no expiry here.
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const expireSteps = Effect.gen(function*() {
  const db = yield* Database
  const before = (yield* Clock.currentTimeMillis) - 30 * 86400000

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const batch = yield* tx.select({ id: runs.id }).from(runs).where(and(
      eq(runs.journaled, true),
      inArray(runs.status, terminal),
      lt(runs.updated, before),
      exists(tx.select({ run: steps.run }).from(steps).where(eq(steps.run, runs.id)))
    )).orderBy(runs.updated, runs.id).limit(100).for("update", { skipLocked: true })

    if (batch.length) yield* tx.delete(steps).where(inArray(steps.run, batch.map((row) => row.id)))
    return batch.length
  }))
})
