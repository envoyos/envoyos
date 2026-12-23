/**
 * Owner grants for individually published object versions.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { GuestId, InstallationId, ShareId, Uuid } from "./Identifiers.ts"

/**
 * Grants pin a version unless the owner opts into following replacements.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Grant = Schema.Struct({
  expiresAt: Schema.Int,
  limit: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 1_000_000 }))),
  passphrase: Schema.optionalKey(Schema.String.check(Schema.isBetweenLength(8, 256))),
  guestId: Schema.optionalKey(GuestId),
  live: Schema.optionalKey(Schema.Boolean),
  actions: Schema.optionalKey(Schema.NonEmptyArray(Schema.Literals(["preview", "download"])))
})

/**
 * Use the token only in the Share host's URL fragment.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Link = Schema.Struct({ id: ShareId, token: Schema.NonEmptyString })

const id = Uuid
const revision = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/))
const documentActions = Schema.NonEmptyArray(Schema.Literals(["preview", "download", "comment"])).check(
  Schema.isMaxLength(3)
)

/**
 * Owner-approved JPEG previews encoded as base64 without a URL prefix.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentImages = Schema.Array(
  Schema.String.check(Schema.isMaxLength(350000), Schema.isBase64(), Schema.isPattern(/^\/9j\//))
).check(Schema.isBetweenLength(1, 4))

/**
 * Revision is the SHA-256 hex digest of JSON.stringify([title, content, images]).
 * Omit the third element for a plain text document.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentView = Schema.Struct({
  revision,
  title: Schema.NonEmptyString.check(Schema.isMaxLength(200)),
  content: Schema.String.check(Schema.isMaxLength(100000)),
  images: Schema.optionalKey(DocumentImages)
})

/**
 * A private grant defaults to a frozen preview. Expiry is in Unix milliseconds.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentGrant = Schema.Struct({
  ...Grant.fields,
  actions: Schema.optionalKey(documentActions)
})

/**
 * Versioned recipient contract bound to one installation, declared resource and record.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentDescriptor = Schema.Struct({
  format: Schema.Literal(1),
  renderer: Schema.Literal("document"),
  installation: InstallationId,
  resource: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,63}$/)),
  id,
  revision,
  actions: documentActions,
  live: Schema.Boolean,
  expiresAt: Schema.Int
})

/**
 * The HMAC domain tags of shared documents: Core signs the `DocumentQuery` body after `query`, and the app signs its
 * view after `view`. Any change to either body bumps both tags.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const documentTags = { query: "envoyos:document:1:", view: "envoyos:view:1:" } as const

/**
 * Short-lived server request. The receiver authenticates the exact serialized bytes, signed after
 * `documentTags.query`, before querying the app.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentQuery = Schema.Struct({
  descriptor: DocumentDescriptor,
  nonce: id,
  at: Schema.Int
})

/**
 * Owner inventory excludes link secrets and recipient session identifiers.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DocumentShares = Schema.Array(Schema.Struct({
  id,
  live: Schema.Boolean,
  expiresAt: Schema.Int,
  uses: Schema.Int,
  actions: documentActions,
  comments: Schema.Array(Schema.String)
}))
