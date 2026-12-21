/**
 * Maps the failures of webhook endpoints to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { WebhookError } from "@envoyos/integrations/webhooks/Endpoints"
import { Conflict, Invalid, Missing } from "@envoyos/sdk/Errors"
import { absurd } from "effect"

/**
 * Maps webhook endpoint failures.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const webhook = (error: unknown) => {
  if (!(error instanceof WebhookError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Missing":
      return new Missing()
    case "Conflict":
      return new Conflict()
    default:
      return absurd<never>(error.reason)
  }
}
