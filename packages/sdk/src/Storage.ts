/**
 * Versioned object contracts. The host derives storage keys and scope.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, Struct } from "effect"

import { ObjectId, Uuid } from "./Identifiers.ts"

const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const file = {
  name: Schema.NonEmptyString.check(Schema.isMaxLength(255), Schema.isPattern(/^[^\p{Cc}]+$/u)),
  mediaType: Schema.String.check(Schema.isPattern(/^[\w+.-]{1,127}\/[\w+.-]{1,127}$/)),
  bytes: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 5 * 1024 ** 2 * 10_000 })),
  sha256: digest
}

/**
 * One upload request: file metadata, the expected SHA-256 hex digest and a request key. Reuse a key only to resume
 * identical input. `sourceId` and `variant` name a derivative together. `previousId` names the version it replaces.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Upload = Schema.Struct({
  ...file,
  key: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
  previousId: Schema.optionalKey(ObjectId),
  sourceId: Schema.optionalKey(ObjectId),
  variant: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[\w.-]{1,80}$/))),
  collectionId: Schema.optionalKey(Uuid),
  temporary: Schema.optionalKey(Schema.Boolean)
})

/**
 * Declare expected bytes before sending content. Reuse a key only to resume identical input.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Reservation = Upload.mapFields(Struct.pick(["key", "name", "mediaType", "bytes", "sha256", "previousId"]))

/**
 * A resumable transfer with one-based part numbers. `partSize` is in bytes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Transfer = Schema.Struct({
  id: Uuid,
  objectId: ObjectId,
  partSize: Schema.Int.check(Schema.isGreaterThan(0)),
  bytes: Schema.Int,
  sha256: digest,
  expiresAt: Schema.Int,
  state: Schema.Literals(["pending", "completed", "failed", "expired", "aborted"]),
  received: Schema.Array(Schema.Int)
})

/**
 * A checksum-verified, immutable version.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StoredFile = Schema.Struct({ ...file, id: ObjectId, version: Schema.Int })

/**
 * Collection limits in bytes and milliseconds. Zero retention means no scheduled expiry.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Collection = Schema.Struct({
  mediaTypes: Schema.NonEmptyArray(file.mediaType).check(Schema.isMaxLength(128)),
  limitBytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  retentionMs: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 3650 * 86_400_000 }))
})

/**
 * Owner capacity including active logical files and retired physical bytes awaiting reclamation.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Capacity = Schema.Struct({
  used: Schema.Int,
  reserved: Schema.Int,
  retained: Schema.Int,
  limit: Schema.Int
})

/**
 * Storage refusal without provider details. Re-sign an expired link, resume incomplete
 * transfers by key, and use a new key after rejection or integrity failure.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class StorageFailure extends Schema.TaggedError<StorageFailure>()("StorageFailure", {
  reason: Schema.Literals([
    "Invalid",
    "Conflict",
    "QuotaExceeded",
    "Expired",
    "Incomplete",
    "Rejected",
    "Integrity",
    "NotConfigured",
    "Unavailable"
  ])
}) {}

/**
 * A temporary bearer URL and expected digest. Keep the URL out of logs and caches.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SignedDownload = Schema.Struct({ url: Schema.NonEmptyString, bytes: file.bytes, sha256: digest })
