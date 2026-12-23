/**
 * Retention targets for AI usage records, their daily rollups and superseded knowledge models.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { models } from "@envoyos/search/Schema"
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { evaluations, indexes } from "./context/Schema.ts"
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

/**
 * Deletes knowledge configurations beyond the two newest of each knowledge index, with their model rows. Vectors and
 * queued embeddings go with the model through cascades. A configuration is a candidate only while its model is
 * `retiring` and it was activated before `before`: the active configuration and one a rebuild marked `building` stay.
 * The two kept configurations count the active one, so one previous configuration is always ready to roll back to.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneKnowledgeModels: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("AI.pruneKnowledgeModels")(
  function*(before: number, limit: number) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const ranked = tx.select({
          id: indexes.id,
          position: sql<number>`row_number() over (partition by ${indexes.owner}, ${indexes.environment}, ${indexes.app}
            order by ${indexes.created} desc, ${indexes.id} desc)`.as("position")
        }).from(indexes).as("ranked")
        const older = tx.select({ id: ranked.id }).from(ranked).where(gt(ranked.position, 2))

        // An activation locks its index rows first, so skipping locked rows never races a switch.
        const stale = yield* tx.select({ id: indexes.id, model: indexes.model }).from(indexes)
          .innerJoin(models, eq(models.key, indexes.model))
          .where(and(
            inArray(indexes.id, older),
            eq(indexes.active, false),
            lt(indexes.created, before),
            eq(models.purpose, "knowledge"),
            eq(models.state, "retiring")
          ))
          .orderBy(indexes.created, indexes.id).limit(limit).for("update", { of: indexes, skipLocked: true })

        if (!stale.length) return 0

        // A rebuild that started since the read marked its model building, so the recheck keeps it.
        const deleted = yield* tx.delete(models).where(
          and(inArray(models.key, stale.map((row) => row.model)), eq(models.state, "retiring"))
        ).returning({ key: models.key })
        const removed = new Set(deleted.map((row) => row.key))
        const configurations = stale.filter((row) => removed.has(row.model)).map((row) => row.id)

        if (configurations.length) yield* tx.delete(indexes).where(inArray(indexes.id, configurations))

        return removed.size
      })
    )
  }
)

/**
 * Deletes knowledge evaluation reports created before `before`, oldest first.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneEvaluations: Prune<EffectDrizzleQueryError> = Effect.fn("AI.pruneEvaluations")(
  function*(before: number, limit: number) {
    const db = yield* Database

    // Reports are append-only, so no writer locks them, and the runtime has no UPDATE right for a row lock.
    const batch = db.select({ id: evaluations.id }).from(evaluations).where(lt(evaluations.created, before))
      .orderBy(evaluations.created).limit(limit)

    const deleted = yield* db.delete(evaluations).where(inArray(evaluations.id, batch)).returning({
      id: evaluations.id
    })
    return deleted.length
  }
)
