/**
 * The replay dialog's reason field.
 * @stability unstable
 * @since 0.0.1
 */
import { Reason } from "@envoyos/protocol/Events"
import { Option, Schema } from "effect"

const decodeReason = Schema.decodeUnknownOption(Reason)

/**
 * The reason the replay audit records: one line of up to 256 characters.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ReplayForm = Schema.Struct({
  reason: Schema.String.check(
    Schema.makeFilter((text) =>
      Option.isSome(decodeReason(text)) || "Enter a reason on one line, up to 256 characters."
    )
  )
})
