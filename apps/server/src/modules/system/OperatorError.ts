/**
 * The failure every operator command reports to the terminal.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { OperatorFailure } from "@envoyos/protocol/Operator"
import { Schema } from "effect"

/**
 * Why an operator command stopped, with the fields of the `OperatorFailure` envelope: `code` is the refusing error's
 * tag or domain reason, or `Failed`, `TooLarge` or `Malformed`; `reason`, `detail` and `field` carry what the refusal
 * itself says.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class OperatorError
  extends Schema.TaggedError<OperatorError>()("OperatorError", OperatorFailure.fields.error.fields)
{}
