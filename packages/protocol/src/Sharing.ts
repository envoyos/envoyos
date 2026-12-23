/**
 * Browser-safe creation and redemption contracts. The server checks authority and resource state separately.
 * @stability unstable
 * @since 0.0.1
 */
import { GuestId, ShareId, Uuid } from "@envoyos/sdk/Identifiers"
import { DocumentView, Grant } from "@envoyos/sdk/Sharing"
import { Schema } from "effect"

const id = Uuid

/**
 * Actions available to viewers of a share.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShareAction = Schema.Literals(["preview", "download", "upload", "comment"])

/**
 * Kinds of resource a grant can reference.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ShareResource = Schema.Literals(["text", "file", "collection", "drop", "document"])

/**
 * Who can redeem a grant.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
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

export { DocumentDescriptor } from "@envoyos/sdk/Sharing"
export { DocumentView }

/**
 * The part of a share link after `#`: the share id for a public share, or `<id>.<token>` for a link share, where the
 * token is 32 random bytes in base64url. A later form adds a third part that starts with `v` and its version, so no
 * reader mistakes it for these two.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareFragment = Schema.String.check(
  Schema.isPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\.[\w-]{43})?$/i)
)

/**
 * Redeems a share fragment, with the passphrase when the owner set one.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareRedeem = Schema.Struct({
  fragment: ShareFragment,
  passphrase: ShareOptions.fields.passphrase
})

/**
 * Checks that a redeemed share still admits the viewer, and returns the current file or document revision.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareCheck = Schema.Struct({ check: Schema.Literal(true) })

/**
 * One action on a redeemed share. `content` is the text to upload or the comment, and `revision` the document
 * revision a comment refers to.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareRequest = Schema.Struct({
  action: ShareAction,
  revision: Schema.optionalKey(DocumentView.fields.revision),
  content: Schema.optionalKey(Schema.String.check(Schema.isBetweenLength(1, 4096)))
})

/**
 * A request on a redeemed share. The share session travels in the `x-share` header, never in the body.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareAccess = Schema.Union([ShareCheck, ShareRequest])

/**
 * The answer to a share request: a check, a document, a text or an upload receipt. A check slides the share
 * session, and `expiresAt` is the session's new end in Unix milliseconds.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareAccessResult = Schema.Union([
  Schema.Struct({
    valid: Schema.Literal(true),
    expiresAt: Schema.Int,
    file: Schema.optionalKey(SharedFile),
    revision: Schema.optionalKey(DocumentView.fields.revision)
  }),
  DocumentView,
  Schema.Struct({ content: Schema.String }),
  Schema.Struct({ id, uploaded: Schema.Literal(true) })
])

/**
 * A new grant. `fragment` goes after `#` in the share link.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareCreated = Schema.Struct({ id, fragment: ShareFragment })

/**
 * Selects one grant.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareTarget = Schema.Struct({ id: ShareId })

/**
 * A revoked grant.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareRevoked = Schema.Struct({ id: ShareId, revoked: Schema.Literal(true) })

/**
 * One grant as the owner sees it. Times use Unix milliseconds.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareRecord = Schema.Struct({
  id,
  app: Schema.String,
  resourceId: Schema.String,
  resourceType: ShareResource,
  indexPublic: Schema.Boolean,
  maxFiles: Schema.Int,
  maxBytes: Schema.Number,
  audience: ShareAudience,
  guestId: Schema.NullOr(GuestId),
  actions: Schema.Array(ShareAction),
  uses: Schema.Int,
  expiresAt: Schema.Number,
  revokedAt: Schema.NullOr(Schema.Number)
})

/**
 * Text a viewer uploaded or a comment on a shared document.
 *
 * @category schemas
 * @stability unstable
 * @since 0.0.1
 */
export const ShareUploadRecord = Schema.Struct({
  id,
  shareId: ShareId,
  revision: Schema.NullOr(Schema.String),
  content: Schema.String
})
