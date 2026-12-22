/**
 * Middleware for inbound provider webhooks, which carry their own signature instead of a browser credential.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { SignedRelay } from "@envoyos/api/Security"
import { Forbidden, PayloadTooLarge } from "@envoyos/sdk/Errors"
import { ByteSize, Effect, Layer } from "effect"
import { HttpIncomingMessage, HttpServerRequest } from "effect/http"

const relayBytes = 64 * 1024

/**
 * Refuses browser credentials on inbound webhooks and bounds the body before the handler reads it.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const signedRelay = Layer.succeed(
  SignedRelay,
  Effect.fnUntraced(function*(httpEffect) {
    const { headers } = yield* HttpServerRequest.HttpServerRequest

    if (headers.origin !== undefined || headers.cookie !== undefined || headers.authorization !== undefined) {
      return yield* new Forbidden()
    }

    const declared = headers["content-length"]
    if (declared !== undefined && !(Number(declared) <= relayBytes)) return yield* new PayloadTooLarge()

    return yield* Effect.provideService(httpEffect, HttpIncomingMessage.MaxBodySize, ByteSize.bytes(relayBytes))
  })
)
