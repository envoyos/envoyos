/**
 * Retention for application records: Home intents.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { inArray, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { intents } from "./Schema.ts"

/**
 * Deletes intents that expired before `before`, sent or not. A sent intent's run has a deadline at most a day after
 * the pick, which came before expiry, so a cutoff two days back never removes an intent a run still checks.
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneIntents: Prune<EffectDrizzleQueryError> = Effect.fn("Intents.prune")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: intents.id }).from(intents).where(lt(intents.expiresAt, before))
      .orderBy(intents.expiresAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(intents).where(inArray(intents.id, batch)).returning({ id: intents.id })
    return deleted.length
  }
)
