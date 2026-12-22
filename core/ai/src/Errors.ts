/**
 * Public gateway failure vocabulary. Credentials and raw provider responses stay behind this boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BudgetConstraint } from "@envoyos/protocol/ai/Budgets"
import { Schema } from "effect"

/**
 * A sanitized failure safe for API callers. `charge` says whether the attempt cost nothing (`uncharged`), was
 * charged at the usage the provider reported (`settled`), or holds its reservation until the owner reconciles it
 * (`unresolved`). `detail` is a short provider explanation, such as `model_not_found: The model does not exist`, with
 * credentials and the prompt removed.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class AIError extends Schema.TaggedError<AIError>()("AIError", {
  charge: Schema.optionalKey(Schema.Literals(["uncharged", "settled", "unresolved"])),
  receipt: Schema.optionalKey(Schema.String),
  constraint: Schema.optionalKey(BudgetConstraint),
  detail: Schema.optionalKey(Schema.String),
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
 * Creates a gateway error. Pass only a `detail` that went through `providers/Detail.ts`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const reject = (reason: AIError["reason"], detail?: string) =>
  new AIError(detail === undefined ? { reason } : { reason, detail })
