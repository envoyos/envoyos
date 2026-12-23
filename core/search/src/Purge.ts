/**
 * Removes a purged app's search cache generation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Purge } from "@envoyos/database/Retention"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

import { generations } from "./Schema.ts"

/**
 * Deletes the app's cache generation. Its documents, embeddings and links already go with the installation's delete
 * trigger.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeApp: Purge = Effect.fnUntraced(function*(tx, { id }) {
  yield* tx.delete(generations).where(eq(generations.app, id))
})
