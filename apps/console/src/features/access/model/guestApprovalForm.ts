/**
 * The check the owner makes before approving a claimed invitation.
 * @stability unstable
 * @since 0.0.1
 */
import { guestCode } from "@envoyos/protocol/IdentityInvitations"
import { Schema } from "effect"

// Spaces, the hyphen and case do not matter, so `3f2c 9a1b` matches `3F2C-9A1B`.
const normalized = (code: string) => code.replace(/[\s-]/g, "").toUpperCase()

/**
 * The approval form for one claimed invitation. The owner types the guest code, which the guest read out over a
 * separate channel.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function guestApprovalForm(guest: string) {
  const expected = normalized(guestCode(guest))

  return Schema.Struct({
    code: Schema.String.check(
      Schema.makeFilter((code) => normalized(code) === expected || "Enter the guest code, such as 3F2C-9A1B.")
    )
  })
}

/**
 * Whether a narrowed permission set changes the grant and still lets the guest read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function narrowable(current: ReadonlyArray<string>, selected: ReadonlyArray<string>) {
  return selected.length < current.length && selected.some((action) => /\.(read|list)$/.test(action))
}
