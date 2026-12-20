/**
 * Retention targets for execution receipts and connection setup tickets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, inArray, lt, ne, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { executions, setups, unfinishedExecutionStates } from "./Schema.ts"

// Spelled as constants, like the `executions_finished` predicate, so the planner can prove the partial index applies.
const finished = sql`${executions.state} NOT IN (${
  sql.raw(unfinishedExecutionStates.map((state) => `'${state}'`).join(", "))
})`

/**
 * Deletes finished execution receipts last updated before `before`. Pending, approved and running receipts stay, and so
 * does an `unknown` receipt, which waits for the owner to reconcile it. An agent step keeps its row and loses the
 * receipt reference.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneExecutions: Prune<EffectDrizzleQueryError> = Effect.fn("Integrations.pruneExecutions")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(executions).where(inArray(
      executions.id,
      db.select({ id: executions.id }).from(executions)
        .where(and(finished, ne(executions.state, "unknown"), lt(executions.updated, before)))
        .orderBy(executions.updated).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: executions.id })

    return removed.length
  }
)

/**
 * Deletes setup tickets that expired before `before`, whatever their state. An expired ticket can no longer be
 * approved, so only its status poll loses the row.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneSetups: Prune<EffectDrizzleQueryError> = Effect.fn("Integrations.pruneSetups")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(setups).where(inArray(
      setups.id,
      db.select({ id: setups.id }).from(setups).where(lt(setups.expires, before))
        .orderBy(setups.expires).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: setups.id })

    return removed.length
  }
)
