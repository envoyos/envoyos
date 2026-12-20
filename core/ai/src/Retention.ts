/**
 * Retention target for AI usage records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { requests } from "./Schema.ts"

/**
 * Deletes settled AI requests that finished before `before`, oldest first. A request without `finished` still holds a
 * budget reservation, so it stays. Budgets sum by `started`, which never follows `finished`, so a window of at least
 * 62 days never removes a row inside a monthly budget period.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneRequests: Prune<EffectDrizzleQueryError> = Effect.fn("AI.pruneRequests")(
  function*(before: number, limit: number) {
    const db = yield* Database

    // `finished < before` also excludes NULL, which keeps every unsettled request.
    const batch = db.select({ id: requests.id }).from(requests).where(lt(requests.finished, before))
      .orderBy(requests.finished).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(requests).where(inArray(requests.id, batch)).returning({ id: requests.id })
    return deleted.length
  }
)
