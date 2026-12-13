/**
 * URL resolution for published assets only.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect } from "effect"

import { ProcessingError } from "./Transport.ts"

/**
 * Validate the deployment origin before using it in URLs or a document policy.
 *
 * @stability unstable
 * @category configuration
 * @since 0.0.1
 */
export const cdnOrigin = Effect.gen(function*() {
  const provider = yield* Config.Literals(["direct", "cloudflare", "self-hosted"], "ENVOYOS_CDN_PROVIDER").pipe(
    Config.withDefault("direct")
  )
  if (provider === "direct") return ""

  const origin = yield* Config.NonEmptyString("ENVOYOS_CDN_ORIGIN")

  if (!origin.startsWith("https://") || URL.parse(origin)?.origin !== origin) {
    return yield* new ProcessingError({ reason: "Denied" })
  }

  return origin
})

/**
 * Keep private signatures on their original hosts. Only rewrite unsigned public paths.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const publicAsset = Effect.fnUntraced(
  function*(source: string) {
    const url = URL.parse(source)

    if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
      return yield* new ProcessingError({ reason: "InvalidInput" })
    }
    const origin = yield* cdnOrigin
    if (!origin) return source
    if (url.search || url.hash) return yield* new ProcessingError({ reason: "Denied" })

    return origin + url.pathname
  },
  Effect.mapError((error) => error instanceof ProcessingError ? error : new ProcessingError({ reason: "Unavailable" }))
)
