/**
 * One-use file handoffs between installations of the same owner. The sender issues a token bound to the recipient,
 * the owner and one immutable object version. The recipient adopts it into its own collection as a new object on a
 * blob of its own, because blobs and keys belong to one app and reclamation frees them per app.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { capacity } from "@envoyos/limits/Policy"
import { Forbidden } from "@envoyos/sdk/Errors"
import { ObjectId, type OwnerId } from "@envoyos/sdk/Identifiers"
import { and, eq, inArray, isNull, lt } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { UploadError } from "./Contract.ts"
import { StorageProvider } from "./provider/StorageProvider.ts"
import { checkCollection } from "./uploads/Collections.ts"
import { lockQuota, usage } from "./uploads/Quota.ts"
import { blobs, handoffs, objects } from "./uploads/Schema.ts"

/**
 * How long a handoff token stays redeemable, in milliseconds.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const handoffTtl = 10 * 60_000

/**
 * Stores a token that lets `recipient` adopt `objectId` once before it expires, ten minutes from `now` unless
 * `expiresAt` says otherwise, and returns the token. Only its digest is kept, so the token is shown once. `intent`
 * names the Home intent the owner sent the file with, which stands in for a link between the two apps. The recipient
 * adopts an intent's file by the intent, so its token is never shown and no durable row has to hold it.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const issue = Effect.fnUntraced(function*(
  tx: Transaction,
  handoff: {
    readonly app: string
    readonly owner: OwnerId
    readonly objectId: ObjectId
    readonly recipient: string
    readonly now: number
    readonly intent?: string
    readonly expiresAt?: number
  }
) {
  const token = opaqueToken()
  const expiresAt = handoff.expiresAt ?? handoff.now + handoffTtl

  yield* tx.insert(handoffs).values({
    digest: sha256Base64Url(token),
    app: handoff.app,
    owner: handoff.owner,
    objectId: handoff.objectId,
    recipient: handoff.recipient,
    intent: handoff.intent ?? null,
    createdAt: handoff.now,
    expiresAt
  })

  return { token, expiresAt }
})

/**
 * Locks the unused, unexpired handoff that names `recipient` and `owner`, found by its token or by the intent that
 * sent it. Every other case, including an unknown token, fails the same `Forbidden`, so a holder learns nothing about
 * a token it may not use.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const open = Effect.fnUntraced(function*(
  tx: Transaction,
  from: { readonly token: string } | { readonly intent: string },
  scope: { readonly recipient: string; readonly owner: OwnerId; readonly now: number }
) {
  const [row] = yield* tx.select().from(handoffs).where(
    "token" in from ? eq(handoffs.digest, sha256Base64Url(from.token)) : eq(handoffs.intent, from.intent)
  ).for("update")
  if (
    !row || row.recipient !== scope.recipient || row.owner !== scope.owner || row.usedAt !== null ||
    row.expiresAt <= scope.now
  ) return yield* new Forbidden()

  return row
})

/**
 * Marks a token opened in the same transaction as used.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const spend = Effect.fnUntraced(function*(tx: Transaction, digest: string, now: number) {
  yield* tx.update(handoffs).set({ usedAt: now }).where(eq(handoffs.digest, digest))
})

/**
 * Takes the recipient's quota lock and checks that `bytes` more fit its quota and its collection. Returns the
 * collection's retention in milliseconds, zero for none. Fails `UploadError` `QuotaExceeded`, or `Invalid` for a
 * media type the collection refuses.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const admit = Effect.fnUntraced(function*(
  tx: Transaction,
  scope: { readonly app: string; readonly owner: OwnerId; readonly collectionId: string },
  file: { readonly mediaType: string; readonly bytes: number }
) {
  const { app, owner } = scope
  const limit = yield* lockQuota(tx, app, owner)

  const { stored, reserved } = yield* usage(tx, app, owner)
  if (capacity({ scope: app, unit: "bytes", limit, settled: stored, held: reserved }, file.bytes).blocked) {
    return yield* new UploadError({ reason: "QuotaExceeded" })
  }

  return (yield* checkCollection(tx, scope, file.mediaType, file.bytes)) ?? 0
})

/**
 * Copies a blob to a new key of `app` in the same location and checks the copy's size and SHA-256. A server-side
 * copy reports no digest, so its size is checked instead. A failed check removes the copy and fails `Integrity`.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const duplicate = Effect.fnUntraced(function*(
  app: string,
  source: { readonly location: string; readonly key: string; readonly bytes: number; readonly sha256: string }
) {
  const provider = yield* StorageProvider
  const { location, bytes, sha256 } = source
  const key = app + "/objects/" + randomUUID()

  const copied = yield* provider.copy(location, source.key, location, key, bytes)
  const size = copied?.size ?? (yield* provider.head(location, key)).size
  if (size !== bytes || (copied && copied.sha256 !== sha256)) {
    yield* provider.remove(location, key)
    return yield* new UploadError({ reason: "Integrity" })
  }

  return key
})

/**
 * Inserts the adopted object as the first version of a new file, on the recipient's blob with the same content when
 * one exists and otherwise on a new blob at `key`. Returns the object and whether `key` went unused.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const settle = Effect.fnUntraced(function*(
  tx: Transaction,
  adoption: {
    readonly app: string
    readonly owner: OwnerId
    readonly collectionId: string
    readonly location: string
    readonly key: string
    readonly name: string
    readonly mediaType: string
    readonly bytes: number
    readonly sha256: string
    readonly expiresAt: number | null
    readonly now: number
  }
) {
  const { app, owner, location, key, bytes, sha256, now } = adoption

  const [existing] = yield* tx.select({ id: blobs.id }).from(blobs).where(and(
    eq(blobs.app, app),
    eq(blobs.owner, owner),
    eq(blobs.sha256, sha256),
    eq(blobs.bytes, bytes),
    isNull(blobs.deletedAt)
  )).for("update")

  const blobId = existing?.id ?? randomUUID()
  if (!existing) {
    yield* tx.insert(blobs).values({ id: blobId, app, owner, bytes, sha256, location, key, createdAt: now })
  }

  const id = ObjectId.make(randomUUID())
  const [object] = yield* tx.insert(objects).values({
    id,
    app,
    owner,
    blobId,
    bytes,
    sha256,
    name: adoption.name,
    mediaType: adoption.mediaType,
    collectionId: adoption.collectionId,
    rootId: id,
    version: 1,
    createdAt: now,
    expiresAt: adoption.expiresAt
  }).returning()

  return { object, unused: Boolean(existing) }
})

/**
 * Deletes handoff tokens that expired before `before`, used or not.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneHandoffs: Prune<EffectDrizzleQueryError> = Effect.fn("Storage.pruneHandoffs")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ digest: handoffs.digest }).from(handoffs).where(lt(handoffs.expiresAt, before))
      .orderBy(handoffs.expiresAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(handoffs).where(inArray(handoffs.digest, batch)).returning({
      digest: handoffs.digest
    })
    return deleted.length
  }
)
