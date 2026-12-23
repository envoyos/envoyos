/**
 * Removes a purged app's share links.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { shares } from "./Schema.ts"

/**
 * Deletes the app's shares. Their sessions and uploads cascade, so every link to the app stops working.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(shares).where(eq(shares.app, id))
})
