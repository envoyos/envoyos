/**
 * Maps the failures of the installation registry and storage placement moves to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Conflict as RegistryConflict } from "@envoyos/applications/Registry"
import { Conflict, Invalid } from "@envoyos/sdk/Errors"
import { MigrationError } from "@envoyos/storage/maintenance/Migration"
import { absurd } from "effect"

/**
 * Maps installation registry conflicts and storage placement moves. A failed integrity check during a move dies,
 * so the owner sees it in the error report.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const registry = (error: unknown) => {
  if (error instanceof RegistryConflict) return new Conflict()
  if (!(error instanceof MigrationError)) return undefined

  switch (error.reason) {
    case "Conflict":
    case "Expired":
      return new Conflict()
    case "InvalidLocation":
      return new Invalid()
    case "Integrity":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}
