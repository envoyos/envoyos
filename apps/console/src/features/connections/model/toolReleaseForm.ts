/**
 * The tool release import's value: a signed release pasted as JSON.
 * @stability unstable
 * @since 0.0.1
 */
import { SignedTools } from "@envoyos/protocol/Integrations"
import { Schema } from "effect"

/**
 * The pasted text, decoded to the signed release. Anything but a signed release's JSON fails on `release`.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ToolReleaseForm = Schema.Struct({
  release: Schema.fromJsonString(SignedTools).annotate({
    message: "Paste the output of envoyos app sign-tools."
  })
})
