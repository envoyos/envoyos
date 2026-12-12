import { ByteSize, Effect } from "effect"
import { HttpIncomingMessage, type HttpServerRequest } from "effect/http"

const limit = 64 * 1024

// Node caches the bytes for schema decoding. Chunked requests have no declared size.
/** @stability unstable */
export const acceptsBody = (request: HttpServerRequest.HttpServerRequest) => {
  if (Number(request.headers["content-length"]) > limit) return Effect.succeed(false)
  if (request.method !== "POST") return Effect.succeed(true)

  return request.arrayBuffer.pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
    Effect.match({ onFailure: () => false, onSuccess: (body) => body.byteLength <= limit })
  )
}
