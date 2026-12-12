/**
 * Part tracking and validation for resumable file transfers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, isNull } from "drizzle-orm"
import { Effect } from "effect"

import { StorageProvider } from "../provider/StorageProvider.ts"
import { type Upload, uploadParts, uploads } from "./Schema.ts"

/**
 * Returns the number of parts, counting an empty object as one part.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const count = (row: Upload) => Math.max(1, Math.ceil(row.bytes / row.partSize))

/**
 * Returns the expected length of a one-based part, including a short final part.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const partBytes = (row: Upload, number: number) =>
  Math.min(row.partSize, row.bytes - (number - 1) * row.partSize)

/**
 * Starts a provider upload and resolves concurrent attempts to the winning provider ID.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const initiate = Effect.fnUntraced(function*(row: Upload) {
  if (row.providerId) return row.providerId

  const db = yield* Database
  const provider = yield* StorageProvider
  const providerId = yield* provider.initiate(row.location, row.key)

  const [claimed] = yield* db.update(uploads).set({ providerId }).where(and(
    eq(uploads.id, row.id),
    isNull(uploads.providerId),
    eq(uploads.state, "pending")
  )).returning({ id: uploads.id })

  if (claimed) return providerId

  yield* provider.abort(row.location, row.key, providerId)
  const [winner] = yield* db.select().from(uploads).where(and(eq(uploads.id, row.id), eq(uploads.state, "pending")))

  return winner?.providerId
})

/**
 * Returns provider metadata, or `undefined` only when the object is missing.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const head = Effect.fnUntraced(function*(location: string, key: string) {
  const provider = yield* StorageProvider
  return yield* provider.head(location, key).pipe(
    Effect.catchTag(
      "ProviderError",
      (error) => error.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(error)
    )
  )
})

/**
 * Refreshes pending upload receipts from provider parts with valid numbers and sizes.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const receipts = Effect.fnUntraced(function*(row: Upload) {
  const db = yield* Database
  const provider = yield* StorageProvider
  if (!row.providerId) return []

  const listed = yield* provider.parts(row.location, row.key, row.providerId)
  const valid = listed.filter(({ number, size }) =>
    Number.isSafeInteger(number) && number > 0 && number <= count(row) && size === partBytes(row, number)
  ).sort((a, b) => a.number - b.number)

  yield* db.transaction((tx) => Effect.gen(function*() {
    const [current] = yield* tx.select().from(uploads).where(eq(uploads.id, row.id)).for("update")
    if (current.state !== "pending") return

    yield* tx.delete(uploadParts).where(eq(uploadParts.uploadId, row.id))
    if (valid.length > 0) {
      yield* tx.insert(uploadParts).values(valid.map(({ number, size, etag }) => ({
        uploadId: row.id,
        number,
        bytes: size,
        etag
      })))
    }
  }))

  return valid
})
