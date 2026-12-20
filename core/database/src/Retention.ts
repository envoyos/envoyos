/**
 * The contract every retention target implements. Each owning package exports its prune functions with this shape,
 * and the server's retention runner calls them in batches.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect } from "effect"

import { Database } from "./Database.ts"
import { idempotency, idempotencyTtl } from "./schema/Idempotency.ts"

/**
 * Deletes at most `limit` rows whose clock is older than `before` (Unix milliseconds) and returns how many it deleted.
 * A prune runs one short transaction, takes its rows with `FOR UPDATE SKIP LOCKED`, lets cascades remove children and
 * never calls a provider. A target that must free remote objects declares the provider in `R`, selects in one short
 * transaction, calls the provider with none open and marks its rows in a second transaction that rechecks them.
 *
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type Prune<E = never, R = Database> = (before: number, limit: number) => Effect.Effect<number, E, R>

/**
 * Deletes idempotency keys created before `before`, in creation order. The window is fixed at `idempotencyTtl`, and
 * a cutoff later than that is clamped to it, so a prune never removes a key that would still replay.
 *
 * @category maintenance
 * @stability unstable
 * @since 0.0.1
 */
export const pruneIdempotency: Prune<EffectDrizzleQueryError> = Effect.fnUntraced(function*(before, limit) {
  const db = yield* Database
  const cutoff = Math.min(before, (yield* Clock.currentTimeMillis) - idempotencyTtl)

  // The table has a composite key, so the batch is addressed by physical row within this one statement.
  const batch = db.select({ row: sql`ctid` }).from(idempotency)
    .where(lt(idempotency.createdAt, cutoff))
    .orderBy(idempotency.createdAt)
    .limit(limit)
    .for("update", { skipLocked: true })

  const deleted = yield* db.delete(idempotency)
    .where(sql`ctid = ANY(ARRAY(${batch}))`)
    .returning({ key: idempotency.keyDigest })

  return deleted.length
})
