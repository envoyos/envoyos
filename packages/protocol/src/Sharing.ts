/**
 * Browser-safe creation and redemption contracts. The server checks authority and resource state separately.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

const id = Schema.String.check(Schema.isUUID())

/** Actions available to viewers of a share. @internal */
export const ShareAction = Schema.Literals(["preview", "download", "upload", "comment"])

/** Kinds of resource a grant can reference. @internal */
export const ShareResource = Schema.Literals(["text", "file", "collection", "drop", "document"])

/** Who can redeem a grant. @internal */
export const ShareAudience = Schema.Literals(["guest", "link", "public"])

/**
 * Owner choices for a single expiring grant. Times use Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShareOptions = Schema.Struct({
  app: Schema.NonEmptyString,
  resourceId: id,
  resourceType: Schema.optional(ShareResource),
  live: Schema.optionalKey(Schema.Boolean),
  maxBytes: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1099511627776 }))),
  maxFiles: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 }))),
  audience: ShareAudience,
  guestId: Schema.optional(id),
  actions: Schema.NonEmptyArray(ShareAction).check(Schema.isMaxLength(ShareAction.literals.length)),
  expiresAt: Schema.Int,
  limit: Schema.optional(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 }))),
  indexPublic: Schema.optional(Schema.Boolean),
  confirm: Schema.optional(Schema.Boolean),
  passphrase: Schema.optional(Schema.String.check(Schema.isBetweenLength(8, 256)))
})

/**
 * Public file metadata returned after a share is redeemed. Excludes the storage key and checksum.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const SharedFile = Schema.Struct({ id, name: Schema.String, bytes: Schema.Int, mediaType: Schema.String })

/**
 * Session and viewer permissions returned by the redemption endpoint.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareGrant = Schema.Struct({
  session: Schema.String,
  document: Schema.optional(Schema.Boolean),
  live: Schema.optional(Schema.Boolean),
  expiresAt: Schema.optional(Schema.Int),
  file: Schema.optional(SharedFile),
  drop: Schema.optional(Schema.Boolean),
  collectionId: Schema.optional(id),
  dropId: Schema.optional(id),
  actions: Schema.Array(ShareAction)
})

export { DocumentDescriptor, DocumentView } from "@envoyos/sdk/Sharing"
