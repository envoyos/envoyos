/**
 * The email channel dialog's values and the rules that turn them into a channel registration.
 * @stability unstable
 * @since 0.0.1
 */
import { DestinationRegistration, Mailbox, VerificationCode } from "@envoyos/protocol/Notifications"
import { Option, Schema } from "effect"

const valid = <S extends Schema.Decoder<unknown>>(schema: S) => (value: unknown) =>
  Option.isSome(Schema.decodeUnknownOption(schema)(value))

const label = DestinationRegistration.fields.label

/**
 * Adding an email channel: the address and an optional label of up to 80 characters.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EmailChannelForm = Schema.Struct({
  address: Schema.String.check(
    Schema.makeFilter((text) => valid(Mailbox)(text.trim()) || "Enter an email address such as you@example.com.")
  ),
  label: Schema.String.check(
    Schema.makeFilter((text) => text.trim() === "" || valid(label)(text.trim()) || "Use at most 80 characters.")
  )
})

/**
 * Verifying a channel: the 8-digit code the server sent.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ChannelCodeForm = Schema.Struct({
  code: Schema.String.check(Schema.makeFilter((text) => valid(VerificationCode)(text) || "Enter all 8 digits."))
})

/**
 * The registration for valid form values. A blank label becomes the address, or `Email` when the address is too long
 * to be a label.
 *
 * ```ts
 * import { emailRegistration } from "./features/settings/model/emailChannelForm.ts"
 *
 * emailRegistration({ address: " you@example.com ", label: "" })
 * // { label: "you@example.com", destination: { kind: "email", address: "you@example.com" } }
 * ```
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function emailRegistration(values: typeof EmailChannelForm.Type): typeof DestinationRegistration.Type {
  const address = values.address.trim()
  const named = values.label.trim()

  return {
    label: named !== "" ? named : valid(label)(address) ? address : "Email",
    destination: { kind: "email", address }
  }
}
