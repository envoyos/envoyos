/**
 * Request and response schemas for the identity ceremonies and the owner's account controls on the Home origin. The
 * server checks authority and account state separately.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BindingId, type GuestId, type OwnerId, PrincipalId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

/**
 * The account kind a sign-in may produce. Home names it, so a passkey of the other kind never rotates the session.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AccountKind = Schema.Literals(["owner", "guest"])

/**
 * The signed-in owner or guest the server resolved from a session. Narrowing on `kind` gives the owner's `OwnerId`,
 * so a guest's ID never reaches an owner-scoped row. The wire `Actor` in `@envoyos/sdk/Session` keeps a plain ID.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Actor =
  | { readonly id: OwnerId; readonly kind: "owner"; readonly fresh: boolean }
  | { readonly id: GuestId; readonly kind: "guest"; readonly fresh: boolean }

/**
 * Who a workflow run or schedule acts for: the owner's or a guest's `PrincipalId`, or `system` for platform work
 * such as the search repair schedule. Columns that hold it stay `text` because `system` is not a UUID.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Principal = Schema.Union([PrincipalId, Schema.Literal("system")])

/**
 * A decoded `Principal`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Principal = typeof Principal.Type

/**
 * Starts a passkey ceremony. `secret` is the invitation for `guest` and a recovery code for `recover`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Begin = Schema.Struct({
  mode: Schema.Literals(["guest", "recover", "add", "login"]),
  secret: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(512))),
  expect: Schema.optionalKey(AccountKind)
})

/**
 * The challenge and the WebAuthn options to pass to `navigator.credentials`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Challenge = Schema.Struct({
  challenge: Schema.String,
  options: Schema.Json.annotate({
    description: "Open by design: WebAuthn creation or request options JSON, passed unchanged to the browser."
  })
})

/**
 * Completes a passkey ceremony with the browser's `PublicKeyCredential.toJSON()` result.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Finish = Schema.Struct({
  challenge: Schema.NonEmptyString.check(Schema.isMaxLength(256)),
  credential: Schema.Json.annotate({
    description: "Open by design: a WebAuthn credential JSON, verified by the server's WebAuthn library."
  }),
  expect: Schema.optionalKey(AccountKind)
})

const name = Schema.String.check(Schema.isMaxLength(64), Schema.isPattern(/^[^\p{Cc}\p{Bidi_Control}]+$/u))

/**
 * The fewest characters a new owner password may have, counted as Unicode code points.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const minimumPasswordLength = 8

/**
 * Owner password sign-in, setup, change, recovery and restore. `avatar` is a base64 JPEG saved with first setup.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PasswordRequest = Schema.Struct({
  mode: Schema.Literals(["setup", "login", "change", "recover", "restore"]),
  username: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/)),
  password: Schema.String.check(Schema.isMaxLength(128)),
  workspaceName: Schema.optionalKey(name),
  displayName: Schema.optionalKey(name),
  secret: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(512))),
  expect: Schema.optionalKey(AccountKind),
  avatar: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(48000)))
})

/**
 * Confirms the signed-in owner with the current password, or with a passkey's response to a challenge.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Confirmation = Schema.Union([
  Schema.Struct({ password: PasswordRequest.fields.password }),
  Schema.Struct({ challenge: Finish.fields.challenge, credential: Finish.fields.credential })
])

/**
 * The account a ceremony signed in or enrolled. `codes` are new recovery codes, shown once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Enrollment = Schema.Struct({
  id: Schema.String,
  kind: AccountKind,
  codes: Schema.optionalKey(Schema.Array(Schema.String))
})

/**
 * A new set of recovery codes, shown once.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RecoveryCodes = Schema.Struct({ codes: Schema.Array(Schema.String) })

/**
 * Binds an invitation to the signed-in guest.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Claim = Schema.Struct({ invitation: Schema.NonEmptyString.check(Schema.isMaxLength(128)) })

/**
 * The invitation a claim bound.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Claimed = Schema.Struct({ id: Uuid })

/**
 * Reads a guest's demo records, and adds one when `message` is set and the role allows it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Demo = Schema.Struct({
  app: Schema.NonEmptyString,
  message: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(256)))
})

/**
 * A guest's isolated demo records.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DemoView = Schema.Struct({
  environment: Schema.Literal("demo"),
  app: Schema.String,
  role: Schema.String,
  items: Schema.Array(Schema.Struct({ id: Schema.String, message: Schema.String }))
})

/**
 * A domain-move handshake on the proposed host. The Home step also carries the owner's password.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DomainHandoff = Schema.Struct({
  proof: Schema.String.check(Schema.isMaxLength(128)),
  username: Schema.optionalKey(PasswordRequest.fields.username),
  password: Schema.optionalKey(PasswordRequest.fields.password)
})

/**
 * The next host and its proof after the Home step, or the Home origin after activation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const DomainStep = Schema.Union([
  Schema.Struct({ host: Schema.String, proof: Schema.String }),
  Schema.Struct({ home: Schema.String })
])

/**
 * A completed action without a result.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Done = Schema.Struct({ ok: Schema.Literal(true) })

/**
 * Selects one owner-visible record.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Target = Schema.Struct({ id: Uuid })

/**
 * Selects one passkey by its WebAuthn credential ID.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PasskeyTarget = Schema.Struct({ id: Schema.NonEmptyString.check(Schema.isMaxLength(1024)) })

/**
 * Revokes one integration binding at the revision the owner reviewed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BindingRevision = Schema.Struct({ id: BindingId, revision: Schema.Int })

/**
 * An active Home session. Times use Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const SessionRecord = Schema.Struct({
  id: Schema.String,
  subject: Schema.String,
  verified: Schema.Number,
  expires: Schema.Number
})

/**
 * One identity audit row, newest first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const AuditRecord = Schema.Struct({
  id: Schema.String,
  actor: Schema.String,
  action: Schema.String,
  target: Schema.String,
  decision: Schema.String,
  at: Schema.Number,
  trace: Schema.String
})

/**
 * One enrolled owner passkey.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PasskeyRecord = Schema.Struct({ id: Schema.String })

/**
 * Metadata of one vault credential and the records that use it. Never carries the value.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CredentialRecord = Schema.Struct({
  id: Schema.String,
  service: Schema.String,
  purpose: Schema.String,
  createdAt: Schema.NullOr(Schema.Number),
  rotatedAt: Schema.NullOr(Schema.Number),
  lastUsedAt: Schema.NullOr(Schema.Number),
  version: Schema.String,
  suspended: Schema.Boolean,
  dependents: Schema.Array(Schema.String)
})

/**
 * One step of a vault key rotation. `complete` is true when no record uses an older key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const VaultRotation = Schema.Struct({ complete: Schema.Boolean, id: Schema.optionalKey(Schema.String) })
