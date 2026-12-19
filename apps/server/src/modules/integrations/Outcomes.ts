/**
 * Fixed result codes for the OAuth callbacks.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { IntegrationError } from "@envoyos/integrations/Authority"

/**
 * Result codes the Google callback appends to the Console accounts page. The set is fixed, so provider error text
 * never reaches the browser.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type GoogleOutcome = "connected" | "cancelled" | "expired" | "incomplete" | "mismatch" | "failed"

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
