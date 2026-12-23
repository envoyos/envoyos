/**
 * Removes a purged app's inbox items and notification preferences.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { eq, inArray } from "drizzle-orm"
import { Effect } from "effect"

import { inbox, occurrences, preferences } from "./Schema.ts"

/**
 * Deletes the app's inbox items with their occurrences, whose deliveries cascade, and the owner's preferences for the
 * app.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  const items = tx.select({ id: inbox.id }).from(inbox).where(eq(inbox.app, id))
  yield* tx.delete(occurrences).where(inArray(occurrences.item, items))
  yield* tx.delete(inbox).where(eq(inbox.app, id))
  yield* tx.delete(preferences).where(eq(preferences.app, id))
})
