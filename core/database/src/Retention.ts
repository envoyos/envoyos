/**
 * The contracts every retention target and app purge implement. Each owning package exports its prune and purge
 * functions with these shapes. The server's retention runner calls the prunes in batches, and an app purge calls every
 * purge.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect } from "effect"

import { Database, type Transaction } from "./Database.ts"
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
 * Deletes what one purged app left in an owning package's tables. It runs inside the purge transaction, before the
 * installation row goes, so a failure keeps the installation and every row. `id` is the installation id and `slug` its
 * manifest id, for the few tables keyed by the manifest id. `now` is the purge time in Unix milliseconds. A purge never
 * calls a provider.
 *
 * @category models
 * @stability unstable
 * @since 0.0.1
 */
export type Purge<E = EffectDrizzleQueryError> = (
  tx: Transaction,
  app: { readonly id: string; readonly slug: string },
  now: number
) => Effect.Effect<void, E>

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
