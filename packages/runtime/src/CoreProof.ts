/**
 * The proof on a synchronous call from Core into this app: an HMAC of the body under a key derived from the
 * installation credential, with a domain-separated tag per route. Shared by the document and reference routes, and
 * not exported from the package.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Redacted } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHash, createHmac, timingSafeEqual } from "node:crypto"

import * as RuntimeConfig from "./RuntimeConfig.ts"

const headers = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" }

/** @internal */
export const missing = HttpServerResponse.empty({ status: 404, headers })

/** @internal */
export const unavailable = HttpServerResponse.empty({ status: 503, headers })

/** Whether Core's clock reading `at` is within ten seconds of `now`. @internal */
export const fresh = (at: number, now: number) => Math.abs(now - at) <= 10000

/**
 * The installation's origin and id, and its HMAC key: the base64url SHA-256 of the credential, which is what Core
 * stores for it.
 * @internal
 */
export const verifier = Effect.gen(function*() {
  const origin = yield* RuntimeConfig.origin
  const installation = yield* RuntimeConfig.installation
  const secret = yield* RuntimeConfig.credential
  const key = createHash("sha256").update(Redacted.value(secret)).digest("base64url")

  // A request with browser credentials, from another host, too large or signed with another key or tag is refused
  // without logging: anyone can reach the route.
  const read = Effect.fnUntraced(function*(tag: string, maxBytes: number) {
    const request = yield* HttpServerRequest.HttpServerRequest
    const proof = request.headers["x-envoyos-proof"]
    if (
      !proof || !/^[\w-]{43}$/.test(proof) || request.headers.origin || request.headers.cookie ||
      request.headers.authorization
    ) return Option.none<string>()

    if ("https://" + request.headers.host !== origin) return Option.none<string>()

    const raw = yield* request.text.pipe(
      Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(maxBytes)),
      Effect.option
    )
    if (Option.isNone(raw)) return raw

    const expected = createHmac("sha256", key).update(tag + raw.value).digest("base64url")
    if (!timingSafeEqual(Buffer.from(proof), Buffer.from(expected))) return Option.none<string>()

    return raw
  })

  const reply = (tag: string, body: string) =>
    HttpServerResponse.text(body, {
      contentType: "application/json",
      headers: { ...headers, "x-envoyos-proof": createHmac("sha256", key).update(tag + body).digest("base64url") }
    })

  return { installation, read, reply }
})
