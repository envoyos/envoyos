/**
 * The failure every operator command reports to the terminal.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

/**
 * Why an operator command stopped: the core refused it, it failed for another reason, its input was too large or
 * invalid. `code` carries the refusing error's reason or tag, the only detail the operator sees.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OperatorError extends Schema.TaggedError<OperatorError>()("OperatorError", {
  reason: Schema.Literals(["Refused", "Failed", "TooLarge", "Invalid"]),
  code: Schema.optional(Schema.String)
}) {}
