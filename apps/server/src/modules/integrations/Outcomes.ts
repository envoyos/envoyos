/**
 * Public responses for integration failures and Google consent results.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Unauthorized } from "@envoyos/identity/Contract"
import { IntegrationError } from "@envoyos/integrations/Authority"
import { ProviderError } from "@envoyos/integrations/providers/Operations"
import { Effect } from "effect"
import { HttpServerResponse } from "effect/http"

/**
 * Maps integration failures to safe HTTP responses. Only an invalid session returns 401, so a policy refusal or an
 * account that needs reconnecting never signs the owner out.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const failure = (error: unknown) => {
  const respond = (status: number, _tag: string) => Effect.succeed(HttpServerResponse.jsonUnsafe({ _tag }, { status }))

  if (error instanceof Unauthorized) return respond(401, "Unauthorized")

  if (error instanceof IntegrationError || error instanceof ProviderError) {
    switch (error.reason) {
      case "Limited":
        return respond(429, "Limited")
      case "Invalid":
        return respond(400, "Invalid")
      case "Missing":
        return respond(404, "Missing")
      case "Conflict":
      case "IdentityChanged":
        return respond(409, "Conflict")
      case "Denied":
        return respond(403, "Forbidden")
      case "Unauthorized":
      case "Reauthorize":
      case "UnsupportedScope":
        return respond(403, "Reauthorize")
    }
  }

  return respond(503, "Unavailable")
}

/**
 * Result codes the Google callback appends to the Console accounts page. The set is fixed, so provider error text
 * never reaches the browser.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GoogleOutcome = "connected" | "cancelled" | "signin" | "expired" | "incomplete" | "mismatch" | "failed"

/**
 * Classifies a failed Google callback. `cancelled` takes precedence because Google reports a declined consent screen
 * through the `error` query parameter.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const googleOutcome = (error: unknown, declined: boolean): GoogleOutcome => {
  if (declined) return "cancelled"
  if (error instanceof Unauthorized) return "signin"
  if (!(error instanceof IntegrationError)) return "failed"

  switch (error.reason) {
    case "Denied":
      return "expired"
    case "Reauthorize":
    case "UnsupportedScope":
      return "incomplete"
    case "Conflict":
    case "IdentityChanged":
      return "mismatch"
    default:
      return "failed"
  }
}
