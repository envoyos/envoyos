/**
 * Retention target for closed sensitive operation windows.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { limits } from "./Schema.ts"

/**
 * Deletes limit buckets whose window closed before `before`. The next charge to a missing bucket starts a new window,
 * which is what a closed one does too.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneLimits: Prune<EffectDrizzleQueryError> = Effect.fn("Admission.pruneLimits")(function*(before, limit) {
  const db = yield* Database

  const removed = yield* db.delete(limits).where(inArray(
    limits.bucket,
    db.select({ bucket: limits.bucket }).from(limits).where(lt(limits.until, before))
      .orderBy(limits.until).limit(limit).for("update", { skipLocked: true })
  )).returning({ bucket: limits.bucket })

  return removed.length
})
