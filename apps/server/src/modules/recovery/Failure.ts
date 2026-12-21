/**
 * Maps the failures of recovery to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { RecoveryError } from "@envoyos/recovery/RecoveryPoint"
import { Conflict } from "@envoyos/sdk/Errors"
import { absurd } from "effect"

/**
 * Maps recovery failures. Every reason is a state that no longer allows the step, so each answers `Conflict`.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const recovery = (error: unknown) => {
  if (!(error instanceof RecoveryError)) return undefined

  switch (error.reason) {
    case "Conflict":
    case "Isolation":
    case "Review":
      return new Conflict()
    default:
      return absurd<never>(error.reason)
  }
}
