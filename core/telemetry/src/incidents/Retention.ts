/**
 * Retention target for resolved incidents.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { incidents } from "./Schema.ts"

/**
 * Deletes incidents resolved before `before`, oldest first. Notes go by cascade. An open incident has no `resolved`
 * time, so it stays.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneIncidents: Prune<EffectDrizzleQueryError> = Effect.fn("Incidents.pruneIncidents")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: incidents.id }).from(incidents).where(lt(incidents.resolved, before))
      .orderBy(incidents.resolved).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(incidents).where(inArray(incidents.id, batch)).returning({ id: incidents.id })
    return deleted.length
  }
)
