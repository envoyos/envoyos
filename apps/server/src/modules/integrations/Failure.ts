/**
 * Maps the failures of integrations and their providers to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { IntegrationError } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Contract"
import {
  Conflict,
  Forbidden,
  Invalid,
  Malformed,
  Missing,
  RateLimited,
  Reauthorize,
  Unavailable
} from "@envoyos/sdk/Errors"
import { absurd } from "effect"

const limited = (retryAfter: number | undefined) =>
  new RateLimited(retryAfter === undefined ? {} : { retryAfter: Math.min(Math.max(retryAfter, 1), 3600) })

/**
 * Maps integration and provider failures. Every reason that means the account must be connected again answers
 * `Reauthorize`, never `Unauthorized`, so a provider refusal never signs the owner out. An unknown outcome dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const integration = (error: unknown) => {
  if (error instanceof ProviderError) {
    switch (error.reason) {
      case "Invalid":
        return new Invalid()
      case "Denied":
        return new Forbidden()
      case "Unauthorized":
        return new Reauthorize()
      case "Missing":
        return new Missing()
      case "Limited":
        return limited(error.retryAfter)
      case "Temporary":
        return new Unavailable()
      case "Rejected":
        return new Malformed()
      case "Unknown":
        return undefined
      default:
        return absurd<never>(error.reason)
    }
  }

  if (!(error instanceof IntegrationError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Missing":
      return new Missing()
    case "Conflict":
    case "IdentityChanged":
      return new Conflict()
    case "Denied":
      return new Forbidden()
    case "Reauthorize":
    case "UnsupportedScope":
      return new Reauthorize()
    case "Limited":
      return limited(error.retryAfter)
    case "Unavailable":
      return new Unavailable()
    case "Unknown":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}
