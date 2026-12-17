/**
 * Public gateway failure vocabulary. Provider responses and credentials stay behind this boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { constraint } from "@envoyos/protocol/AI"
import { Schema } from "effect"

/**
 * A sanitized failure safe for API callers.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AIError extends Schema.TaggedError<AIError>()("AIError", {
  charge: Schema.optionalKey(Schema.Literals(["uncharged", "unresolved"])),
  receipt: Schema.optionalKey(Schema.String),
  constraint: Schema.optionalKey(constraint),
  reason: Schema.Literals([
    "Invalid",
    "Denied",
    "Unavailable",
    "Limited",
    "Conflict",
    "Unpriced",
    "Budget",
    "Malformed",
    "Interrupted",
    "Unknown"
  ])
}) {}

/**
 * Creates a gateway error without preserving provider messages.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const reject = (reason: AIError["reason"]) => new AIError({ reason })
