/**
 * Operator-configured remote OpenAI-compatible service.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect } from "effect"

import { reject } from "../../Errors.ts"

/**
 * Resolve the approved HTTPS base URL including its API prefix.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.gen(function*() {
  const value = yield* Config.String("ENVOYOS_AI_COMPATIBLE_BASE")
  const url = URL.parse(value)

  if (!url || url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    return yield* reject("Denied")
  }

  return url.href.replace(/\/$/, "")
})
