/**
 * Fence storage moves before the host disconnects or replaces a bucket.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { releaseStorage } from "@envoyos/storage/maintenance/Placement"
import { Clock, Effect } from "effect"

/**
 * Releases pending storage moves in one transaction so the host can safely detach or replace a bucket.
 * @internal
 */
export const canDetachStorage = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  yield* db.transaction((tx) => releaseStorage(tx, now))
}).pipe(
  // The one-shot provider probe opens a pool only for this step, so changes to other providers never need the database.
  Effect.provide(Database.layer)
)
