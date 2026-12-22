/**
 * Request and response schemas for guest invitations, mailed invitation proofs and the owner's invitation controls.
 * The server checks authority and invitation state separately.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { GuestId, Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { mailbox, verificationCode } from "./Notifications.ts"

/**
 * The expiry stored for access that never ends, in Unix milliseconds (the last millisecond of year 9999). An
 * invitation with `days` of 0 expires at this time, and screens show it as ongoing.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const ongoingAccess = 253402300799999

/**
 * An invitation for one app and role. `days` of 0 never expires. `workspace` and `actions` apply to installed apps.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Invite = Schema.Struct({
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(100)),
  app: Schema.NonEmptyString,
  role: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  days: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 365 })),
  workspace: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,47}$/))),
  actions: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(64))),
  redeemHours: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 168 }))
})

/**
 * A new invitation. `invitation` is the secret the guest claims with, returned once. Times use Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Invitation = Schema.Struct({
  id: Uuid,
  invitation: Schema.String,
  redeemUntil: Schema.Number,
  expires: Schema.Number
})

/**
 * An invitation mailed to `email`. The guest proves the address before the invitation becomes claimable.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EmailInvite = Schema.Struct({ ...Invite.fields, email: mailbox })

/**
 * A mailed invitation and the provider's answer to the first message.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EmailInvitation = Schema.Struct({
  id: Uuid,
  redeemUntil: Schema.Number,
  expires: Schema.Number,
  delivery: Schema.String
})

/**
 * Sends a code for a mailed link, or checks one when `code` is set.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const VerifyInvite = Schema.Struct({
  link: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9_-]{43}$/)),
  code: Schema.optionalKey(verificationCode)
})

/**
 * A sent code, a wrong code, or the claimable invitation once the code matched.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const VerifyInviteResult = Schema.Union([
  Schema.Struct({ delivery: Schema.String }),
  Schema.Struct({ verified: Schema.Literal(false) }),
  Schema.Struct({ verified: Schema.Literal(true), invitation: Schema.NonEmptyString })
])

/**
 * Selects one of the owner's invitations.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InvitationTarget = Schema.Struct({ id: Uuid })

/**
 * Confirms a claimed invitation. An installed app also needs the guest the owner reviewed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Confirm = Schema.Struct({ id: Uuid, guestId: Schema.optionalKey(GuestId) })

/**
 * The code a guest reads out to the owner before approval: the first and last four characters of the guest ID, in
 * capitals, such as `3F2C-9A1B`. Home shows it once the guest accepts an invitation, and Console asks the owner to type
 * it before confirming.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const guestCode = (guestId: string) => (guestId.slice(0, 4) + "-" + guestId.slice(-4)).toUpperCase()

/**
 * Disables a guest and revokes every invitation and workspace grant they hold.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Disable = Schema.Struct({ guestId: GuestId })

/**
 * The guest an owner disabled.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Disabled = Schema.Struct({ id: GuestId })

/**
 * One of the owner's invitations. `app` is the app slug.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InvitationRecord = Schema.Struct({
  id: Uuid,
  app: Schema.String,
  role: Schema.String,
  workspace: Schema.String,
  actions: Schema.Array(Schema.String),
  revision: Schema.Int,
  label: Schema.String,
  guestId: Schema.NullOr(GuestId),
  confirmed: Schema.Boolean,
  revoked: Schema.Boolean,
  redeemUntil: Schema.Number,
  expires: Schema.Number
})

/**
 * The owner's invitations, latest expiry first.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InvitationList = Schema.Struct({ invitations: Schema.Array(InvitationRecord) })
