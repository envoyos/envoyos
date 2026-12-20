/**
 * Read-only comparison of file references with physical objects, for the operator.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, isNull, lte, ne, or } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { ProviderError, StorageProvider } from "../provider/StorageProvider.ts"
import { blobs, objects, uploads } from "../uploads/Schema.ts"
import { generatedKey, orphanGrace, referencedKeys } from "./Reclaim.ts"
import { moves } from "./Schema.ts"

/**
 * Reports what the scheduled reclaim targets would still do for one app and which live files lack their bytes. It
 * changes nothing. Counts: uploads to expire or clean up, expired temporary files, moves to close, live blobs missing
 * or with the wrong size, generated keys no row references (`orphans`, with the bytes of those past the grace in
 * `reclaimable`) and abandoned multipart uploads.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const reconcile = Effect.fn("Storage.reconcile")(function*(app: string) {
  const provider = yield* StorageProvider
  if (!provider.locations.length) return yield* new ProviderError({ reason: "Unavailable" })
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const report = {
    expired: 0,
    cleanup: 0,
    temporary: 0,
    retired: 0,
    missing: 0,
    wrongSize: 0,
    orphans: 0,
    abandoned: 0,
    reclaimable: 0,
    missingIds: Array<string>()
  }

  const attempts = yield* db.select({ state: uploads.state }).from(uploads).where(and(
    eq(uploads.app, app),
    isNull(uploads.cleanedAt),
    or(ne(uploads.state, "pending"), lte(uploads.expiresAt, now))
  ))
  report.expired = attempts.filter((row) => row.state === "pending").length
  report.cleanup = attempts.length - report.expired

  report.temporary = yield* db.$count(
    objects,
    and(eq(objects.app, app), isNull(objects.deletedAt), lte(objects.expiresAt, now))
  )

  const retired = yield* db.select({ id: moves.id }).from(moves).innerJoin(blobs, eq(moves.blobId, blobs.id)).where(and(
    eq(blobs.app, app),
    ne(moves.state, "closed"),
    or(lte(moves.retainUntil, now), and(eq(moves.state, "copying"), lte(blobs.deletedAt, now - orphanGrace)))
  ))
  report.retired = retired.length

  for (const location of provider.locations) {
    const live = yield* db.select({ id: blobs.id, key: blobs.key, bytes: blobs.bytes }).from(blobs).where(
      and(eq(blobs.location, location), eq(blobs.app, app), isNull(blobs.deletedAt))
    )
    const unseen = new Map(live.map((row) => [row.key, row]))

    let cursor: string | undefined
    do {
      const page = yield* provider.list(location, app + "/", cursor)
      cursor = page.next

      for (const item of page.items) {
        const row = unseen.get(item.key)
        unseen.delete(item.key)
        if (row && row.bytes !== item.size) report.wrongSize++
      }

      const generated = page.items.filter((item) => generatedKey.test(item.key))
      const referenced = yield* referencedKeys(location, generated.map((item) => item.key))
      for (const item of generated) {
        if (referenced.has(item.key)) continue

        report.orphans++
        if (item.modified <= now - orphanGrace) report.reclaimable += item.size
      }
    } while (cursor)

    report.missing += unseen.size
    report.missingIds.push(...[...unseen.values()].map((row) => row.id))

    do {
      const page = yield* provider.pending(location, app + "/", cursor)
      cursor = page.next

      const old = page.items.filter((item) => generatedKey.test(item.key) && item.modified <= now - orphanGrace)
      const referenced = yield* referencedKeys(location, old.map((item) => item.key))
      report.abandoned += old.filter((item) => !referenced.has(item.key)).length
    } while (cursor)
  }

  return report
})
