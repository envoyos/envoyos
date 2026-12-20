/**
 * Resumable transfer operations for authorized callers.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, isNull } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { type Access, UploadError } from "../Contract.ts"
import { StorageProvider } from "../provider/StorageProvider.ts"
import { authorize, cleanup, pending, terminate } from "./Lifecycle.ts"
import { count, head, initiate, partBytes, receipts } from "./Multipart.ts"
import { type Derivative, publish } from "./Publication.ts"
import { reserve, type UploadInput } from "./Reservation.ts"
import { type Upload, uploads } from "./Schema.ts"

/**
 * Exposes the input and failure types for upload requests.
 *
 * @stability unstable
 * @category re-exports
 * @since 0.0.1
 */
export { UploadError, type UploadInput }

const inspect = Effect.fnUntraced(function*(row: Upload) {
  const { id, objectId, partSize, bytes, sha256, expiresAt } = row
  const details = { id, objectId, partSize, bytes, sha256, expiresAt }
  if (row.state !== "pending") return { ...details, state: row.state, received: [] }

  const now = yield* Clock.currentTimeMillis
  if (expiresAt <= now) {
    yield* terminate(id, "expired", now)
    return { ...details, state: "expired" as const, received: [] }
  }

  const staged = yield* head(row.location, row.key)
  const received = staged?.size === row.bytes
    ? Array.from({ length: count(row) }, (_, index) => index + 1)
    : (yield* receipts(row)).map((part) => part.number)

  return { ...details, state: row.state, received }
})

/**
 * Reserves space or reopens a matching upload and reports the received parts.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const start = Effect.fn("Uploads.start")(function*(access: Access, input: UploadInput) {
  return yield* inspect(yield* reserve(access, input))
})

/**
 * Checks access and refreshes the upload's current progress.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const status = Effect.fn("Uploads.status")(function*(access: Access, id: string) {
  return yield* inspect(yield* authorize(access, id))
})

/**
 * Issues a short-lived URL for the requested part and expected byte length.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const sign = Effect.fn("Uploads.sign")(function*(access: Access, id: string, number: number) {
  const row = yield* authorize(access, id, true)
  yield* pending(row)
  if (!Number.isSafeInteger(number) || number < 1 || number > count(row)) {
    return yield* new UploadError({ reason: "Invalid" })
  }

  const provider = yield* StorageProvider
  if (count(row) === 1) return { url: yield* provider.signWrite(row.location, row.key, row.bytes) }

  const providerId = yield* initiate(row)
  if (!providerId) return yield* new UploadError({ reason: "Conflict" })

  return { url: yield* provider.signPart(row.location, row.key, providerId, number, partBytes(row, number)) }
})

const stage = Effect.fnUntraced(function*(row: Upload) {
  const staged = yield* head(row.location, row.key)
  if (staged) {
    if (staged.size !== row.bytes) return yield* new UploadError({ reason: "Incomplete" })
    return
  }

  if (!row.providerId) return yield* new UploadError({ reason: "Incomplete" })

  const parts = yield* receipts(row)
  if (parts.length !== count(row) || parts.some(({ number }, index) => number !== index + 1)) {
    return yield* new UploadError({ reason: "Incomplete" })
  }

  const provider = yield* StorageProvider
  yield* provider.complete(row.location, row.key, row.providerId, parts)
})

const candidate = Effect.fnUntraced(function*(row: Upload) {
  const { location, candidateKey } = row
  if (candidateKey && (yield* head(location, candidateKey))) return candidateKey

  yield* stage(row)

  // A late copy from an interrupted request must never overwrite a published key.
  const key = row.app + "/objects/" + randomUUID()
  const db = yield* Database
  const [claimed] = yield* db.update(uploads).set({ candidateKey: key }).where(and(
    eq(uploads.id, row.id),
    eq(uploads.state, "pending"),
    candidateKey ? eq(uploads.candidateKey, candidateKey) : isNull(uploads.candidateKey)
  )).returning({ id: uploads.id })
  if (!claimed) return yield* new UploadError({ reason: "Conflict" })

  const provider = yield* StorageProvider
  yield* provider.copy(location, row.key, location, key, row.bytes)
  return key
})

/**
 * Verifies the uploaded content and returns the published object ID on success or replay.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const complete = Effect.fn("Uploads.complete")(function*<E = never, R = never>(
  access: Access,
  id: string,
  prepare?: (
    row: Upload & { readonly owner: OwnerId },
    key: string,
    scanned?: Uint8Array
  ) => Effect.Effect<ReadonlyArray<Derivative>, E, R>
) {
  const row = yield* authorize(access, id, true)
  if (row.state !== "completed") {
    yield* pending(row)

    const provider = yield* StorageProvider
    const onInterrupt = Effect.onInterrupt(() =>
      Effect.logInfo("Storage verification interrupted", { app: row.app, id })
    )
    const key = yield* candidate(row).pipe(onInterrupt)
    const verified = yield* provider.verify(row.location, key, row).pipe(onInterrupt)
    if (verified.sha256 !== row.sha256 || verified.size !== row.bytes) {
      yield* terminate(id, "failed", yield* Clock.currentTimeMillis, key)
      return yield* new UploadError({ reason: "Integrity" })
    }

    if ("scan" in verified && verified.scan !== "clean") {
      yield* terminate(id, "failed", yield* Clock.currentTimeMillis, key)
      return yield* new UploadError({ reason: verified.scan === "infected" ? "Rejected" : "Unscannable" })
    }

    // `authorize` matched the row to `access`, so the row's owner is the access owner.
    const owned = { ...row, owner: access.owner }
    const outputs = prepare ? yield* prepare(owned, key, "body" in verified ? verified.body : undefined) : []
    yield* publish(access, row, key, outputs)
  }

  yield* cleanup(id)
  return { id: row.objectId }
})

/**
 * Cancels the reservation and cleans up the provider upload.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const abort = Effect.fn("Uploads.abort")(function*(access: Access, id: string) {
  const row = yield* authorize(access, id)
  yield* terminate(row.id, "aborted", yield* Clock.currentTimeMillis)
  return { ok: true as const }
})

/**
 * Terminates a pending upload only if its deadline has passed.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const expire = (id: string, now: number) => terminate(id, "expired", now)
