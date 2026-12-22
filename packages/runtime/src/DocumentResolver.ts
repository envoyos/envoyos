/**
 * Authenticated read-only projection for the installation's Core. Never runs with a browser session.
 * @stability unstable
 * @since 0.0.1
 */
import { DocumentQuery, DocumentView } from "@envoyos/sdk/Sharing"
import { Clock, Effect, Layer, Option, Redacted, Schema } from "effect"
import * as ByteSize from "effect/ByteSize"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createHash, createHmac, timingSafeEqual } from "node:crypto"

import * as RuntimeConfig from "./RuntimeConfig.ts"

const headers = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" }
const missing = HttpServerResponse.empty({ status: 404, headers })
const unavailable = HttpServerResponse.empty({ status: 503, headers })
const decode = Schema.decodeUnknownEffect(Schema.fromJsonString(DocumentQuery), { onExcessProperty: "error" })

/**
 * Mount only in installed mode. Resolve a single eligible record by its stable UUID.
 * Return undefined for deleted or private records. Do not call back into the issuer. A failure of `resolve` is logged
 * with its cause and answered with 503, so an outage never reads as a deleted record.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const documentResolver = <E, R>(
  resolve: (resource: string, id: string) => Effect.Effect<typeof DocumentView.Type | undefined, E, R>
) =>
  Layer.unwrap(Effect.gen(function*() {
    const origin = yield* RuntimeConfig.origin
    const installation = yield* RuntimeConfig.installation
    const secret = yield* RuntimeConfig.credential
    const key = createHash("sha256").update(Redacted.value(secret)).digest("base64url")

    return HttpRouter.add(
      "POST",
      "/envoyos/document",
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const proof = request.headers["x-envoyos-proof"]
        if (
          !proof || !/^[\w-]{43}$/.test(proof) || request.headers.origin || request.headers.cookie ||
          request.headers.authorization
        ) return missing

        if ("https://" + request.headers.host !== origin) return missing

        // An unreadable, oversized or malformed request is a refusal, never a reason to log.
        const raw = yield* request.text.pipe(
          Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(4096)),
          Effect.option
        )
        if (Option.isNone(raw)) return missing

        const expected = createHmac("sha256", key).update("envoyos:document:1:" + raw.value).digest("base64url")
        if (!timingSafeEqual(Buffer.from(proof), Buffer.from(expected))) return missing

        const query = yield* decode(raw.value).pipe(Effect.option)
        if (Option.isNone(query)) return missing

        const { descriptor, at, nonce } = query.value
        const now = yield* Clock.currentTimeMillis
        if (
          Math.abs(now - at) > 10000 || descriptor.expiresAt <= now ||
          descriptor.installation !== installation
        ) return missing

        const found = yield* resolve(descriptor.resource, descriptor.id)
        if (!found) return missing
        const view = yield* Schema.decodeUnknownEffect(DocumentView, { onExcessProperty: "error" })(found)
        const body = JSON.stringify({ nonce, view })
        const signature = createHmac("sha256", key).update("envoyos:view:1:" + body).digest("base64url")
        return HttpServerResponse.text(body, {
          contentType: "application/json",
          headers: { ...headers, "x-envoyos-proof": signature }
        })
      }).pipe(
        // A failing resolver is an outage, not a missing document.
        Effect.tapCause((cause) =>
          Effect.logError("Document resolution failed", cause).pipe(Effect.annotateLogs({ reason: "Resolver" }))
        ),
        Effect.catch(() => Effect.succeed(unavailable))
      )
    )
  }))
