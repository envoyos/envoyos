/**
 * Removes a purged app's settings overrides.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { overrides } from "./Schema.ts"

/**
 * Deletes the overrides the owner set for the app. Device overrides name a digest of the app and device, and stay
 * with the device.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(overrides).where(and(eq(overrides.scope, "application"), eq(overrides.target, id)))
})
