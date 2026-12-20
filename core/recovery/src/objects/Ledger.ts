/**
 * The ledger of objects already copied into the isolated recovery location. The archive is append-only and
 * content-addressed, so a recorded key needs no read on the next capture.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, inArray } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { archived } from "../Schema.ts"

/**
 * The archive key of a blob. The key never changes once written.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const blobKey = (file: { readonly blobId: string; readonly sha256: string }) =>
  "content/" + file.blobId + "/" + file.sha256

/**
 * The archive key of product bytes. Products with the same content share one key.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const productKey = (product: { readonly sha256: string }) => "product-content/" + product.sha256

/**
 * Record a key that now holds the expected bytes in the archive.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const record = Effect.fnUntraced(function*(key: string, sha256: string, bytes: number) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.insert(archived).values({ key, sha256, bytes, copiedAt: now, verifiedAt: now }).onConflictDoUpdate({
    target: archived.key,
    set: { sha256, bytes, verifiedAt: now }
  })
})

/**
 * Keys the ledger already records with the expected content. Capture skips them without a request to the archive.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const recorded = Effect.fnUntraced(
  function*(entries: ReadonlyArray<{ readonly key: string; readonly sha256: string; readonly bytes: number }>) {
    const db = yield* Database
    const found = new Set<string>()

    for (let start = 0; start < entries.length; start += 1000) {
      const page = entries.slice(start, start + 1000)
      const expected = new Map(page.map((entry) => [entry.key, entry]))
      const rows = yield* db.select({ key: archived.key, sha256: archived.sha256, bytes: archived.bytes })
        .from(archived)
        .where(inArray(archived.key, [...expected.keys()]))

      for (const row of rows) {
        const entry = expected.get(row.key)

        if (entry?.sha256 === row.sha256 && entry.bytes === row.bytes) found.add(row.key)
      }
    }

    return found
  }
)

/**
 * Forget a ledger row, so the next copy reads the archive again.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const forget = Effect.fnUntraced(function*(key: string, sha256: string) {
  const db = yield* Database

  yield* db.delete(archived).where(and(eq(archived.key, key), eq(archived.sha256, sha256)))
})
