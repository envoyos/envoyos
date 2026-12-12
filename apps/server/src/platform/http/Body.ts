/**
 * Inbound request size enforcement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { ByteSize, Effect } from "effect"
import { HttpIncomingMessage, type HttpServerRequest } from "effect/http"

const limit = 64 * 1024

// Node caches the bytes for schema decoding. Chunked requests have no declared size.
/**
 * Bounds declared and streamed POST bodies at 64 KiB before decoding.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const acceptsBody = (request: HttpServerRequest.HttpServerRequest) => {
  if (Number(request.headers["content-length"]) > limit) return Effect.succeed(false)
  if (request.method !== "POST") return Effect.succeed(true)

  return request.arrayBuffer.pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
    Effect.match({ onFailure: () => false, onSuccess: (body) => body.byteLength <= limit })
  )
}
