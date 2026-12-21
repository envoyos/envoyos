/**
 * The check the owner makes before approving a claimed invitation.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * The approval form for one claimed invitation. The owner types the last six characters of the guest ID, which the
 * guest read out over a separate channel. Case and surrounding spaces do not matter.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export function guestApprovalForm(guest: string) {
  const suffix = guest.slice(-6).toLowerCase()

  return Schema.Struct({
    code: Schema.String.check(
      Schema.makeFilter((code) =>
        code.trim().toLowerCase() === suffix || "Enter the last six characters of the guest ID."
      )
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
