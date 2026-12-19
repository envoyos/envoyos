/**
 * Admission and replay checks for new uploads.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { blocked } from "@envoyos/database/Capabilities"
import { Database } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import { capacity } from "@envoyos/limits/Policy"
import { and, eq, inArray } from "drizzle-orm"
import { Clock, Config, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { type Access, event, UploadError } from "../Contract.ts"
import { placement } from "../maintenance/Schema.ts"
import { ProviderError, StorageProvider } from "../provider/StorageProvider.ts"
import { checkCollection } from "./Collections.ts"
import { cleanup } from "./Lifecycle.ts"
import { ancestry } from "./Publication.ts"
import { lockQuota, usage } from "./Quota.ts"
import { type Upload, uploads } from "./Schema.ts"

const ttl = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 365 * 86_400_000 })),
  "STORAGE_UPLOAD_TTL_MS"
).pipe(Config.withDefault(86_400_000))

const partSize = 5 * 1024 ** 2
const identifier = Schema.String.check(Schema.isUUID())
const Request = Schema.Struct({
  key: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
  name: Schema.NonEmptyString.check(Schema.isMaxLength(255), Schema.isPattern(/^[^\p{Cc}]+$/u)),
  mediaType: Schema.String.check(Schema.isPattern(/^[\w+.-]{1,127}\/[\w+.-]{1,127}$/)),
  bytes: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: partSize * 10_000 })),
  sha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
  previousId: Schema.optionalKey(identifier),
  sourceId: Schema.optionalKey(identifier),
  variant: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[\w.-]{1,80}$/))),
  collectionId: Schema.optionalKey(identifier),
  temporary: Schema.optionalKey(Schema.Boolean)
})

/**
 * File metadata, expected checksum and request key for a resumable upload.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type UploadInput = typeof Request.Type

/**
 * Validates metadata and reserves quota once per matching upload request.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const reserve = Effect.fnUntraced(function*(access: Access, input: UploadInput) {
  if (
    !Schema.is(Request)(input) || Boolean(input.sourceId) !== Boolean(input.variant) ||
    (input.previousId && input.sourceId) || input.variant?.startsWith("auto-")
  ) return yield* new UploadError({ reason: "Invalid" })

  const { app, owner, principal, dropId } = access
  if (dropId && (input.previousId || input.sourceId || input.collectionId || input.temporary)) return yield* denied

  const db = yield* Database
  const provider = yield* StorageProvider
  if (!provider.locations.includes(provider.primary)) return yield* new ProviderError({ reason: "Unavailable" })

  const lifetime = yield* ttl
  const { bytes, name, sha256, mediaType } = input
  const metadata = {
    name,
    bytes,
    sha256,
    mediaType,
    previousId: input.previousId ?? null,
    sourceId: input.sourceId ?? null,
    variant: input.variant ?? null,
    collectionId: input.collectionId ?? null,
    temporary: input.temporary ?? false
  }
  const keyDigest = sha256Base64Url(input.key)
  const requestDigest = sha256Base64Url(JSON.stringify(metadata))

  const reserved = yield* db.transaction((tx) => Effect.gen(function*() {
    const limit = yield* lockQuota(tx, app, owner)
    if (yield* blocked(tx, "storage", [app])) return yield* denied

    // Only a pending or completed upload holds its key. A retry after success stays idempotent, and a retry after a
    // terminal failure starts again.
    const [existing] = yield* tx.select().from(uploads).where(and(
      eq(uploads.app, app),
      eq(uploads.owner, owner),
      eq(uploads.principal, principal),
      eq(uploads.keyDigest, keyDigest),
      inArray(uploads.state, ["pending", "completed"])
    )).for("update")

    const now = yield* Clock.currentTimeMillis
    const overdue = existing?.state === "pending" && existing.expiresAt <= now
    if (existing && overdue) {
      yield* tx.update(uploads).set({ state: "expired" }).where(eq(uploads.id, existing.id))
      yield* event(tx, app, owner, "storage.upload.expired", existing.id, now)
    }

    if (existing && !overdue) {
      if (existing.dropId !== (dropId ?? null)) return yield* denied
      yield* access.check(tx, "use", bytes)
      if (existing.requestDigest !== requestDigest) return yield* new UploadError({ reason: "Conflict" })
      return { row: existing, expired: undefined }
    }

    yield* access.check(tx, "reserve", bytes)
    const { stored, reserved } = yield* usage(tx, app, owner)
    if (capacity({ scope: app, unit: "bytes", limit, settled: stored, held: reserved }, bytes).blocked) {
      yield* Effect.logWarning("Storage quota exceeded", { app, bytes, stored, reserved, limit })
      return yield* new UploadError({ reason: "QuotaExceeded" })
    }

    const id = randomUUID()
    const [target] = provider.local
      ? yield* tx.select().from(placement).where(eq(placement.id, "files")).for("share")
      : []
    const location = target?.destination ?? provider.primary
    if (!provider.locations.includes(location)) return yield* new ProviderError({ reason: "Unavailable" })
    const row: Upload = {
      id,
      app,
      owner,
      principal,
      dropId: dropId ?? null,
      keyDigest,
      requestDigest,
      ...metadata,
      objectId: randomUUID(),
      partSize,
      location,
      key: app + "/staging/" + id,
      providerId: null,
      candidateKey: null,
      state: "pending",
      createdAt: now,
      expiresAt: now + lifetime,
      cleanedAt: null
    }

    yield* checkCollection(tx, row, mediaType, bytes)
    yield* ancestry(tx, row, now)
    yield* tx.insert(uploads).values(row)
    yield* event(tx, app, owner, "storage.upload.reserved", id, now)
    return { row, expired: overdue ? existing.id : undefined }
  }))

  // Provider cleanup runs after commit, as `terminate` does.
  if (reserved.expired) yield* cleanup(reserved.expired)

  return reserved.row
})
