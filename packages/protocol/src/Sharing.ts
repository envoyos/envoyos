/**
 * Browser-safe creation and redemption contracts. The server checks authority and resource state separately.
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Grant } from "@envoyos/sdk/Sharing"
import { Schema } from "effect"

const id = Uuid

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
  ...Grant.fields,
  app: Schema.NonEmptyString,
  resourceId: id,
  resourceType: Schema.optionalKey(ShareResource),
  maxBytes: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1099511627776 }))),
  maxFiles: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000 }))),
  audience: ShareAudience,
  actions: Schema.NonEmptyArray(ShareAction).check(Schema.isMaxLength(ShareAction.literals.length)),
  indexPublic: Schema.optionalKey(Schema.Boolean),
  confirm: Schema.optionalKey(Schema.Boolean)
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
  document: Schema.optionalKey(Schema.Boolean),
  live: Schema.optionalKey(Schema.Boolean),
  expiresAt: Schema.optionalKey(Schema.Int),
  file: Schema.optionalKey(SharedFile),
  drop: Schema.optionalKey(Schema.Boolean),
  collectionId: Schema.optionalKey(id),
  dropId: Schema.optionalKey(id),
  actions: Schema.Array(ShareAction)
})

export { DocumentDescriptor, DocumentView } from "@envoyos/sdk/Sharing"
