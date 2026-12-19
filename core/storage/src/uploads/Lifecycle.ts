/**
 * Expiry and cancellation of pending uploads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { Forbidden, Missing } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"

import { type Access, event, UploadError } from "../Contract.ts"
import { StorageProvider } from "../provider/StorageProvider.ts"
import { type Upload, uploads } from "./Schema.ts"

const identifier = Schema.is(Uuid)

/**
 * Checks the acting principal's access to the requested upload. Another principal's upload answers `Missing`, and a
 * blocked storage capability answers `Forbidden` for writes.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const authorize = Effect.fnUntraced(function*(access: Access, id: string, write = false) {
  if (!identifier(id)) return yield* new Missing()
  const db = yield* Database

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(uploads).where(eq(uploads.id, id))
    if (
      !row || row.app !== access.app || row.owner !== access.owner ||
      row.principal !== access.principal || row.dropId !== (access.dropId ?? null)
    ) return yield* new Missing()

    if (write && (yield* blocked(tx, "storage", [row.app]))) return yield* new Forbidden()
    yield* access.check(tx, "use", row.bytes)
    return row
  }))
})

/**
 * Cleans up staging objects and unfinished multipart transfers after a terminal state.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const cleanup = Effect.fnUntraced(function*(id: string) {
  const db = yield* Database
  const provider = yield* StorageProvider
  const [row] = yield* db.select().from(uploads).where(eq(uploads.id, id))
  if (!row || row.cleanedAt !== null || row.state === "pending") return

  if (row.providerId && row.state !== "completed") {
    yield* provider.abort(row.location, row.key, row.providerId)
  }

  yield* provider.remove(row.location, row.key)
  if (row.candidateKey) yield* provider.remove(row.location, row.candidateKey)

  yield* db.update(uploads).set({ cleanedAt: yield* Clock.currentTimeMillis, candidateKey: null }).where(
    eq(uploads.id, id)
  )
})

/**
 * Closes a reservation and starts cleanup. Expiration only applies after the upload deadline.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const terminate = Effect.fnUntraced(
  function*(id: string, state: "expired" | "aborted" | "failed", now: number, expectedKey?: string) {
    const db = yield* Database

    yield* db.transaction((tx) => Effect.gen(function*() {
      const [row] = yield* tx.select().from(uploads).where(eq(uploads.id, id)).for("update")
      if (!row) return yield* new Missing()
      if (row.state !== "pending") {
        if (state !== "expired" && state !== row.state) return yield* new UploadError({ reason: "Conflict" })
        return
      }
      if (state === "expired" && row.expiresAt > now) return
      if (expectedKey && expectedKey !== row.candidateKey) return yield* new UploadError({ reason: "Conflict" })

      yield* tx.update(uploads).set({ state }).where(eq(uploads.id, id))
      yield* event(tx, row.app, row.owner, "storage.upload." + state, id, now)
    }))

    yield* cleanup(id)
  }
)

/**
 * Rejects terminal uploads and expires overdue reservations.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const pending = Effect.fnUntraced(function*(row: Upload) {
  if (row.state !== "pending") return yield* new UploadError({ reason: "Conflict" })
  const now = yield* Clock.currentTimeMillis
  if (row.expiresAt <= now) {
    yield* terminate(row.id, "expired", now)
    return yield* new UploadError({ reason: "Conflict" })
  }
})
