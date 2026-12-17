/**
 * Portable application content. Credentials, authorizations and device state have no place in the archive.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { applicationId } from "./Identifiers.ts"
import { Reference } from "./Resource.ts"

const digest = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))

/**
 * Immutable object bytes with a checksum of the raw bytes.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ObjectFile = Schema.Struct({
  id: Reference.fields.id,
  name: Schema.NonEmptyString.check(Schema.isMaxLength(255)),
  mediaType: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  sha256: digest,
  base64: Schema.String.check(Schema.isMaxLength(1_398_104))
})

/**
 * Each content record owns attachment references and named outbound links.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Manifest = Schema.Struct({
  format: Schema.Literal(1),
  application: applicationId,
  installation: Reference.fields.installation,
  records: Schema.Array(Schema.Struct({
    origin: Reference,
    content: Schema.Json,
    attachments: Schema.Array(Reference.fields.id),
    links: Schema.Array(Schema.Struct({ relation: Reference.fields.kind, target: Reference }))
  })),
  objects: Schema.Array(ObjectFile)
})

/**
 * Manifest integrity is independent of JSON object property ordering. A checksum is not authentication.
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
  destination: Reference.fields.installation,
  bytesRequired: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  review: digest,
  records: Schema.Array(Schema.Struct({
    origin: Reference,
    id: Reference.fields.id,
    links: Schema.Array(Schema.Struct({ relation: Reference.fields.kind, target: Reference }))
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
