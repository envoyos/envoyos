/**
 * Retention target for expired sign-in proofs.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { challenges } from "./passkeys/Schema.ts"
import { flows } from "./Schema.ts"

const pruneChallenges = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(challenges).where(inArray(
    challenges.challenge,
    tx.select({ challenge: challenges.challenge }).from(challenges).where(lt(challenges.expiresAt, before))
      .orderBy(challenges.expiresAt).limit(limit).for("update", { skipLocked: true })
  )).returning({ challenge: challenges.challenge })

  return removed.length
})

const pruneCodes = Effect.fnUntraced(function*(tx: Transaction, before: number, limit: number) {
  const removed = yield* tx.delete(flows).where(inArray(
    flows.state,
    tx.select({ state: flows.state }).from(flows).where(lt(flows.expires, before))
      .orderBy(flows.expires).limit(limit).for("update", { skipLocked: true })
  )).returning({ state: flows.state })

  return removed.length
})

/**
 * Deletes passkey challenges and authorization requests and codes that expired before `before`. An expired row is
 * refused wherever it is read, so deleting it changes no outcome.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneExpired: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Identity.pruneExpired")(
  function*(before, limit) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        let removed = 0

        for (const prune of [pruneChallenges, pruneCodes]) {
          if (removed >= limit) break

          removed += yield* prune(tx, before, limit - removed)
        }

        return removed
      })
    )
  }
)
