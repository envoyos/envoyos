/**
 * Retention target for agent run history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, eq, inArray, isNotNull, isNull, lt, notExists, notInArray, or } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { alias } from "drizzle-orm/pg-core"
import { Effect } from "effect"

import { runs } from "./Schema.ts"
import { active } from "./State.ts"

const parent = alias(runs, "parent")

/**
 * Deletes finished agent runs last updated before `before`, oldest first. Steps go by cascade.
 *
 * Only runs outside the active set whose encrypted state `Triggers.expire` has already released qualify. A child stays
 * while its parent is active or still holds state, because the parent's joined answer checks every child.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneRuns: Prune<EffectDrizzleQueryError> = Effect.fn("Agents.pruneRuns")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: runs.id }).from(runs).where(and(
      notInArray(runs.status, [...active]),
      isNull(runs.state),
      lt(runs.updated, before),
      notExists(
        db.select({ id: parent.id }).from(parent).where(and(
          eq(parent.id, runs.parent),
          or(inArray(parent.status, [...active]), isNotNull(parent.state))
        ))
      )
    )).orderBy(runs.updated).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(runs).where(inArray(runs.id, batch)).returning({ id: runs.id })
    return deleted.length
  }
)
