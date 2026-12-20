/**
 * Retention targets for AI usage records and their daily rollups.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { requests, usageDays } from "./Schema.ts"

/**
 * Deletes settled AI requests that finished before `before`, oldest first. A request without `finished` still holds a
 * budget reservation, so it stays. Budgets read `ai.usage_days`, not these rows, so pruning never changes a balance.
 * Only the count of unresolved reservations reads requests, by `started`, which never follows `finished`, so a window
 * of at least 62 days never removes a row inside a monthly budget period.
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

/**
 * Deletes daily usage rollups for UTC days that ended before `before`, oldest first. The `usage` window keeps at least
 * 62 days, more than the longest budget period, so no balance ever reads a removed day. A late reconciliation of a
 * request from a removed day leaves the rollups unchanged.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneUsageDays: Prune<EffectDrizzleQueryError> = Effect.fn("AI.pruneUsageDays")(
  function*(before: number, limit: number) {
    const db = yield* Database

    // The table has a composite key, so the batch is addressed by physical row within this one statement.
    const batch = db.select({ row: sql`ctid` }).from(usageDays).where(lt(usageDays.day, before - 86_400_000))
      .orderBy(usageDays.day).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(usageDays).where(sql`ctid = ANY(ARRAY(${batch}))`).returning({
      day: usageDays.day
    })
    return deleted.length
  }
)
