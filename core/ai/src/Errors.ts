/**
 * Public gateway failure vocabulary. Provider responses and credentials stay behind this boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BudgetConstraint } from "@envoyos/protocol/ai/Budgets"
import { Schema } from "effect"

/**
 * A sanitized failure safe for API callers. `charge` says whether the attempt cost nothing (`uncharged`), was
 * charged at the usage the provider reported (`settled`), or holds its reservation until the owner reconciles it
 * (`unresolved`).
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AIError extends Schema.TaggedError<AIError>()("AIError", {
  charge: Schema.optionalKey(Schema.Literals(["uncharged", "settled", "unresolved"])),
  receipt: Schema.optionalKey(Schema.String),
  constraint: Schema.optionalKey(BudgetConstraint),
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
