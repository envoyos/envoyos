/**
 * Removes a purged app's own vault keys, browser sessions and capability blocks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { sessions, vault } from "./Schema.ts"

/**
 * Deletes the vault rows the app stored under its own id, its browser sessions and its blocked capabilities.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(vault).where(eq(vault.service, id))
  yield* tx.delete(sessions).where(eq(sessions.app, id))
  yield* tx.delete(blockedCapabilities).where(eq(blockedCapabilities.app, id))
})
