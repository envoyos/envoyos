/**
 * Private inference uses literal addresses so public DNS cannot redirect private prompts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect } from "effect"

import { reject } from "../../Errors.ts"

/**
 * Accept only loopback and RFC1918 endpoints without credentials, redirects or URL parameters.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.gen(function*() {
  const origin = yield* Config.String("ENVOYOS_AI_OLLAMA_ORIGIN").pipe(Config.withDefault("http://127.0.0.1:11434"))
  const url = URL.parse(origin)

  if (!url || url.origin !== origin || !["http:", "https:"].includes(url.protocol)) return yield* reject("Denied")

  const host = url.hostname

  if (host !== "[::1]" && !/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)[0-9.]+$/.test(host)) {
    return yield* reject("Denied")
  }

  return origin + "/v1"
})
