/**
 * Maps the failures of the AI gateway to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { AIError } from "@envoyos/ai/Errors"
import { Budget, Conflict, Forbidden, Invalid, Malformed, RateLimited, Unavailable } from "@envoyos/sdk/Errors"
import { absurd } from "effect"

/**
 * Maps AI gateway failures. A budget refusal keeps its constraint, a provider refusal keeps its sanitized `detail`,
 * and a profile without a price answers `Budget` because the call cannot be priced. An unknown outcome dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const ai = (error: unknown) => {
  if (!(error instanceof AIError)) return undefined

  const detail = error.detail === undefined ? {} : { detail: error.detail }

  switch (error.reason) {
    case "Invalid":
      return new Invalid(detail)
    case "Denied":
      return new Forbidden(detail)
    case "Budget":
      return new Budget(error.constraint === undefined ? {} : { constraint: error.constraint })
    case "Unpriced":
      return new Budget()
    case "Malformed":
      return new Malformed()
    case "Limited":
      return new RateLimited(detail)
    case "Conflict":
      return new Conflict()
    case "Unavailable":
    case "Interrupted":
      return new Unavailable(detail)
    case "Unknown":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}
