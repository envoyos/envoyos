/**
 * Maps the failures of settings, search and search embeddings to the typed HTTP errors in `@envoyos/sdk/Errors`, for use with `declare` from
 * `platform/http/Failure.ts`. A reason that maps to `undefined` dies.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationConflict, QuotaConflict } from "@envoyos/applications/Conflicts"
import { Budget, Conflict, Invalid, Malformed, RateLimited, Unavailable } from "@envoyos/sdk/Errors"
import { EmbeddingError } from "@envoyos/search/Embedder"
import { SearchError } from "@envoyos/search/Providers"
import { SettingsError } from "@envoyos/settings/Settings"
import { absurd } from "effect"

/**
 * Maps settings failures and the workspace quota and installation conflicts. A corrupt stored value dies.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const settings = (error: unknown) => {
  if (error instanceof QuotaConflict || error instanceof InstallationConflict) return new Conflict()
  if (!(error instanceof SettingsError)) return undefined

  switch (error.reason) {
    case "Invalid":
      return new Invalid()
    case "Conflict":
      return new Conflict()
    case "Corrupt":
      return undefined
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps search failures. A busy index answers `Unavailable` so the client retries.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const search = (error: unknown) => {
  if (!(error instanceof SearchError)) return undefined

  switch (error.reason) {
    case "InvalidProvider":
    case "InvalidRecord":
    case "InvalidPage":
    case "UnknownModel":
      return new Invalid()
    case "Incomplete":
    case "RegistryChanged":
      return new Conflict()
    case "Busy":
      return new Unavailable()
    default:
      return absurd<never>(error.reason)
  }
}

/**
 * Maps search embedding failures. A transient one answers its own retryable error, and one that points at the
 * `system/search-embedding` binding answers `Invalid` or `Malformed`.
 *
 * @stability unstable
 * @category mappers
 * @since 0.0.1
 */
export const embedding = (error: unknown) => {
  if (!(error instanceof EmbeddingError)) return undefined

  switch (error.reason) {
    case "Budget":
      return new Budget()
    case "Limited":
      return new RateLimited()
    case "Unavailable":
      return new Unavailable()
    case "Malformed":
      return new Malformed()
    case "Invalid":
      return new Invalid()
    default:
      return absurd<never>(error.reason)
  }
}
