/**
 * Private inference uses literal addresses so public DNS cannot redirect private prompts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { AIConfig } from "../../AIConfig.ts"
import { reject } from "../../Errors.ts"

/**
 * The origin of the profile, or `AI_OLLAMA_ORIGIN` without one. Accept only loopback and RFC1918 endpoints without credentials, redirects or URL parameters.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const endpoint = Effect.fnUntraced(function*(baseUrl?: string) {
  const origin = baseUrl ?? (yield* AIConfig).ollamaOrigin
  const url = URL.parse(origin)

  if (!url || url.origin !== origin || !["http:", "https:"].includes(url.protocol)) return yield* reject("Denied")

  const host = url.hostname

  if (host !== "[::1]" && !/^(?:127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)[0-9.]+$/.test(host)) {
    return yield* reject(
      "Denied",
      baseUrl
        ? "Use the Ollama server's private IP address, such as http://172.17.0.1:11434. Host names are refused."
        : "Set AI_OLLAMA_ORIGIN to the Ollama server's private IP address, such as http://172.17.0.1:11434. Host names are refused."
    )
  }

  return origin + "/v1"
})
