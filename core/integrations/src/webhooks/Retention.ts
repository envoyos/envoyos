/**
 * Retention targets for incoming webhook receipts and outgoing deliveries.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, inArray, lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { deliveries, finishedDeliveryStates, receipts } from "./Schema.ts"

// Spelled as constants, like the `deliveries_finished` predicate, so the planner can prove the partial index applies.
const finished = sql`${deliveries.state} IN (${
  sql.raw(finishedDeliveryStates.map((state) => `'${state}'`).join(", "))
})`

/**
 * Deletes incoming receipts received before `before`. No row references a receipt. A provider that redelivers after
 * the window is no longer recognized as a duplicate.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneReceipts: Prune<EffectDrizzleQueryError> = Effect.fn("Webhooks.pruneReceipts")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(receipts).where(inArray(
      receipts.id,
      db.select({ id: receipts.id }).from(receipts).where(lt(receipts.received, before))
        .orderBy(receipts.received).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: receipts.id })

    return removed.length
  }
)

/**
 * Deletes accepted, failed and unknown deliveries created before `before`. Their attempts go by cascade. Pending,
 * sending and retrying deliveries stay.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneDeliveries: Prune<EffectDrizzleQueryError> = Effect.fn("Webhooks.pruneDeliveries")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(deliveries).where(inArray(
      deliveries.id,
      db.select({ id: deliveries.id }).from(deliveries).where(and(finished, lt(deliveries.created, before)))
        .orderBy(deliveries.created).limit(limit).for("update", { skipLocked: true })
    )).returning({ id: deliveries.id })

    return removed.length
  }
)
