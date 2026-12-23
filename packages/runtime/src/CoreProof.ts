/**
 * The proof on a synchronous call from Core into this app: an HMAC of the body under the proof key derived from the
 * installation credential, with a domain-separated tag per route. Shared by the document and reference routes and
 * the decision check, and not exported from the package.
 * @stability unstable
 * @since 0.0.1
 */
import { proofKeyDomain } from "@envoyos/sdk/Installation"
import { Effect, Option, Redacted } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHmac, timingSafeEqual } from "node:crypto"

import * as RuntimeConfig from "./RuntimeConfig.ts"

const headers = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" }

/** @internal */
export const missing = HttpServerResponse.empty({ status: 404, headers })

/** @internal */
export const unavailable = HttpServerResponse.empty({ status: 503, headers })

/** Whether Core's clock reading `at` is within ten seconds of `now`. @internal */
export const fresh = (at: number, now: number) => Math.abs(now - at) <= 10000

/**
 * The key Core signs proofs to this app with: HMAC-SHA256 of `proofKeyDomain` keyed with the credential, in base64url.
 * Core stores only a digest of the credential and keeps this key sealed, so neither signs for the app.
 * @internal
 */
export const proofKey = (credential: Redacted.Redacted<string>) =>
  createHmac("sha256", Redacted.value(credential)).update(proofKeyDomain).digest("base64url")

/**
 * The installation's origin and id, and the proof key.
 * @internal
 */
export const verifier = Effect.gen(function*() {
  const origin = yield* RuntimeConfig.origin
  const installation = yield* RuntimeConfig.installation
  const key = proofKey(yield* RuntimeConfig.credential)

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
