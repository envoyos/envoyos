/**
 * Guest invitations: the code that accepts one, and the code emailed for a mailed invitation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * An invitation code, as `Claim` accepts it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InvitationCode = Schema.String.check(
  Schema.makeFilter((value) =>
    value.trim() === ""
      ? "Paste your invitation code."
      : value.trim().length <= 128 || "This invitation code is too long."
  )
)

/**
 * Values that accept an invitation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const JoinForm = Schema.Struct({ invitation: InvitationCode })

/**
 * Values that check the eight-digit code a mailed invitation sends.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const InvitationProofForm = Schema.Struct({
  code: Schema.String.check(
    Schema.makeFilter((value) => /^[0-9]{8}$/.test(value.trim()) || "Enter the eight-digit code from the email.")
  )
})
