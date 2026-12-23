/**
 * Versioned object contracts. The host derives storage keys and scope.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema, Struct } from "effect"

import { applicationId, ObjectId, Uuid } from "./Identifiers.ts"

const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const variant = Schema.String.check(Schema.isPattern(/^[\w.-]{1,80}$/))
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
  variant: Schema.optionalKey(variant),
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
 * One page request over a collection, newest first. `cursor` is the opaque `next` of the previous page. `root` lists
 * the versions of one file and `source` lists the derivatives of one file. Without either, the page holds the
 * collection's files of every version and no derivatives.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FileQuery = Schema.Struct({
  cursor: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(128))),
  limit: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })),
  root: Schema.optionalKey(ObjectId),
  source: Schema.optionalKey(ObjectId)
})

/**
 * A listed version. `createdAt` is in Unix milliseconds. `rootId` names the first version of the file. A derivative
 * carries the file it was made from in `sourceId` and its kind in `variant`, such as `auto-preview`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ListedFile = Schema.Struct({
  ...StoredFile.fields,
  rootId: ObjectId,
  createdAt: Schema.Int,
  sourceId: Schema.optionalKey(ObjectId),
  variant: Schema.optionalKey(variant)
})

/**
 * One page of files. `next` is `null` on the last page. Files published after the first page sort before the cursor,
 * so later pages never repeat a file.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const FilePage = Schema.Struct({ items: Schema.Array(ListedFile), next: Schema.NullOr(Schema.String) })

/**
 * A request to hand one file version to another installed app of the same owner, named by its manifest id. The
 * owner must have granted a link between the two apps, in either direction.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Handoff = Schema.Struct({ id: ObjectId, to: applicationId })

/**
 * A one-use handoff token. It names one recipient, owner and file version, and `expiresAt`, in Unix milliseconds,
 * is ten minutes after issue. Pass it to the recipient only, through a channel the owner approved.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const HandoffToken = Schema.Struct({
  token: Schema.String.check(Schema.isPattern(/^[\w-]{43}$/)),
  expiresAt: Schema.Int
})

/**
 * The recipient's request to adopt a handed-off file into one of its collections, optionally under a new name. The
 * file is named by the handoff token, or, for a file the owner sent with a Home intent, by that intent's id.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Adoption = Schema.Union([
  Schema.Struct({ token: HandoffToken.fields.token, name: Schema.optionalKey(file.name) }),
  Schema.Struct({ intent: Uuid, name: Schema.optionalKey(file.name) })
])

/**
 * The capability that authorizes an installed storage operation. Listing is a read, so `storage.objects.list` needs
 * `storage.objects.read`. A handoff lets a file leave the app, so it needs `storage.objects.share`, and adopting one
 * stores a file, so it needs `storage.objects.write`. Every other operation is its own capability.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const capabilityOf = (operation: string) =>
  operation === "storage.objects.list"
    ? "storage.objects.read"
    : operation === "storage.objects.handoff"
    ? "storage.objects.share"
    : operation === "storage.objects.adopt"
    ? "storage.objects.write"
    : operation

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
