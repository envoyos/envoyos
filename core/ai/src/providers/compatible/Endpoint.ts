/**
 * Operator-configured remote OpenAI-compatible service.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { AIConfig } from "../../AIConfig.ts"
import { reject } from "../../Errors.ts"

/**
 * Resolve the approved HTTPS base URL including its API prefix: the profile's own, or the deployment's. Fails with
 * `Unavailable` when none is configured.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.fnUntraced(function*(baseUrl?: string) {
  const value = baseUrl ?? (yield* AIConfig).compatibleBase

  if (value === undefined) return yield* reject("Unavailable")

  const url = URL.parse(value)

  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    return yield* reject("Denied", "Use an https:// base URL without a query, such as https://models.example.com/v1.")
  }

  return url.href.replace(/\/$/, "")
})
