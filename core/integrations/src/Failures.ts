/**
 * What a provider or token endpoint failure means for the connection that carried it.
 *
 * Only proven loss of consent moves a connection to `reauthorize`. Rate limits cool the connection down, transient
 * failures back off, and client errors leave it alone.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { IntegrationError } from "./Authority.ts"
import type { ProviderError } from "./providers/Contract.ts"
import type { connections } from "./Schema.ts"

/**
 * What one provider outcome means for the connection that carried it. `recheck` marks a 401, which the next health
 * probe confirms before the connection loses consent.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Consequence =
  | { readonly _tag: "Succeeded" }
  | { readonly _tag: "Client" }
  | { readonly _tag: "Transient"; readonly recheck: boolean }
  | { readonly _tag: "Limited"; readonly retryAfterSeconds: number }
  | { readonly _tag: "Consent" }

/**
 * Classifies an execution or refresh outcome. A failure never proves lost consent on its own, so this never returns
 * `Consent`. A rate limit without `Retry-After` waits 60 seconds.
 *
 * @stability unstable
 * @category classification
 * @since 0.0.1
 */
export const classify = (failure: ProviderError | IntegrationError | null): Consequence => {
  if (failure === null) return { _tag: "Succeeded" }

  switch (failure.reason) {
    case "Limited":
      return { _tag: "Limited", retryAfterSeconds: failure.retryAfter ?? 60 }
    case "Temporary":
    case "Unknown":
    case "Unavailable":
      return { _tag: "Transient", recheck: false }
    case "Unauthorized":
      return { _tag: "Transient", recheck: true }
    default:
      return { _tag: "Client" }
  }
}

/**
 * Classifies a failed token endpoint response by its status and RFC 6749 `error` code. Use status 0 for a network
 * failure. A built-in provider that rejects its client has a server configuration problem that reconnecting cannot
 * fix, so it is `Unavailable`. Any other 4xx is `Unavailable` too, because it does not prove lost consent.
 *
 * @stability unstable
 * @category classification
 * @since 0.0.1
 */
export const tokenFailure = (
  status: number,
  error: string | undefined,
  client: "provider" | "registered"
): IntegrationError["reason"] => {
  if (status === 429) return "Limited"
  if (error === "invalid_grant" && (status === 400 || status === 401)) return "Reauthorize"
  if (error === "invalid_scope" && status === 400) return "Reauthorize"
  if ((error === "invalid_client" || error === "unauthorized_client") && client === "registered") return "Reauthorize"

  return "Unavailable"
}

/**
 * Reads a token endpoint's `Retry-After` delta in seconds. A missing or malformed value waits 60 seconds, the same
 * default `classify` uses.
 *
 * @stability unstable
 * @category classification
 * @since 0.0.1
 */
export const retryAfterSeconds = (header: string | undefined) => {
  const seconds = Number(header)

  return header && Number.isSafeInteger(seconds) && seconds > 0 ? seconds : 60
}

/**
 * The connection columns to write for one consequence. From the third consecutive transient failure the cooldown
 * doubles from 30 seconds up to 15 minutes, stretched by `jitter` (1 to 1.25). Times are Unix milliseconds.
 *
 * @stability unstable
 * @category classification
 * @since 0.0.1
 */
export const connectionPatch = (
  account: { readonly failures: number; readonly revision: number },
  consequence: Consequence,
  now: number,
  jitter: number
): Partial<typeof connections.$inferInsert> => {
  switch (consequence._tag) {
    case "Succeeded":
      return { failures: 0, health: "healthy", cooldown: null }
    case "Client":
      return {}
    case "Limited": {
      const seconds = Math.min(3600, Math.max(1, consequence.retryAfterSeconds))

      return { health: "degraded", cooldown: now + seconds * 1000 }
    }
    case "Transient": {
      const failures = account.failures + 1
      const backoff = failures >= 3
        ? { cooldown: now + Math.round(Math.min(900_000, 30_000 * 2 ** (failures - 3)) * jitter) }
        : {}

      return { failures, health: "degraded", ...backoff, ...consequence.recheck && { checked: null } }
    }
    case "Consent":
      return { state: "reauthorize", health: "consent", revision: account.revision + 1, refreshUntil: null }
  }
}
