/**
 * Removes a purged app's resource revision counters and its event switch.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { enabledApps, revisions } from "./Schema.ts"

/**
 * Deletes the app's revision counters and its entry in the enabled apps. Its published events stay until the
 * `activity` window prunes them, so subscribers that already hold them can still finish their deliveries. Automation
 * rules name the source app by manifest id and stay with the owner, so a reinstall keeps them.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(revisions).where(eq(revisions.app, id))
  yield* tx.delete(enabledApps).where(eq(enabledApps.id, id))
})
