/**
 * Portable application content. Credentials, authorizations and device state have no place in the archive.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { Digest } from "effect/crypto"

import { canonical } from "./Canonical.ts"

import { applicationId } from "./Identifiers.ts"
import { Pin, RecordId, resourceName } from "./Resource.ts"

const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))

/**
 * Immutable object bytes with a checksum of the raw bytes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ObjectFile = Schema.Struct({
  id: RecordId,
  name: Schema.NonEmptyString.check(Schema.isMaxLength(255)),
  mediaType: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  sha256: digest,
  base64: Schema.String.check(Schema.isMaxLength(1_398_104))
})

/**
 * Each content record owns attachment references and named outbound links. Every origin belongs to `application`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct({
  format: Schema.Literal(1),
  application: applicationId,
  records: Schema.Array(Schema.Struct({
    origin: Pin,
    content: Schema.Json,
    attachments: Schema.Array(RecordId),
    links: Schema.Array(Schema.Struct({ relation: resourceName, target: Pin }))
  })),
  objects: Schema.Array(ObjectFile)
})

/**
 * The lowercase hex SHA-256 of the archive manifest's canonical JSON, the `sha256` an `Archive` carries. It does not
 * depend on key order. A checksum is not authentication.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const archiveDigest = Effect.fnUntraced(function*(manifest: typeof Manifest.Type) {
  const digest = yield* Digest.Digest
  const encoded = yield* Schema.encodeEffect(Manifest)(manifest)

  return yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(canonical(encoded as Schema.Json)))
})

/**
 * Manifest integrity is independent of JSON object property ordering, through `archiveDigest`. A checksum is not
 * authentication.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Archive = Schema.Struct({ manifest: Manifest, sha256: digest })

/**
 * Dry-run output. A blocked import must be resolved at the source or with an explicit reference map.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Report = Schema.Struct({
  destination: applicationId,
  bytesRequired: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  review: digest,
  records: Schema.Array(Schema.Struct({
    origin: Pin,
    id: RecordId,
    links: Schema.Array(Schema.Struct({ relation: resourceName, target: Pin }))
  })),
  conflicts: Schema.Array(Schema.String)
})

/**
 * Abort before applying a corrupt, stale or conflicting archive.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ImportRejected extends Schema.TaggedError<ImportRejected>()("ImportRejected", {
  reason: Schema.Literals(["Integrity", "InvalidContent", "ReviewRequired"])
}) {}
