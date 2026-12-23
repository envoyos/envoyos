/**
 * Removes a purged app's knowledge indexes and evaluation reports.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { evaluations, indexes } from "./context/Schema.ts"

/**
 * Deletes the app's knowledge indexes and evaluations. Requests and daily usage stay: they are the owner's spend
 * history, which the `usage` window bounds.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(indexes).where(eq(indexes.app, id))
  yield* tx.delete(evaluations).where(eq(evaluations.app, id))
})
