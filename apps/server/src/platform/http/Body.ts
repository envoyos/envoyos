/**
 * Inbound request size enforcement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { isPreferenceKey, preferenceBytes } from "@envoyos/settings/Definitions"
import { ByteSize, Effect } from "effect"
import { HttpIncomingMessage, type HttpServerRequest } from "effect/http"

const generation = /^\/[a-z][a-z0-9-]*\/ai\/(?:generate|structured|stream|prompt|grounded)$/

// Node caches the bytes for schema decoding. Chunked requests have no declared size.
/**
 * Bounds declared and streamed POST bodies before decoding, allowing bounded media on generation routes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const acceptsBody = (request: HttpServerRequest.HttpServerRequest, app = "system") => {
  const path = request.url.split("?")[0]
  const prefix = "/" + app + "/settings/"
  // Allow room for the scope, revision and version around the preference values.
  const limit = request.method === "POST" && path.startsWith(prefix) && isPreferenceKey(app, path.slice(prefix.length))
    ? preferenceBytes + 1024
    : path === "/system/application-host" ?
    256 * 1024
    : path === "/public/files" && request.method === "PUT" ?
    5 * 1024 * 1024
    : generation.test(path)
    ? 13 * 1024 * 1024
    : path === "/system/telemetry/webhook"
    ? 128 * 1024
    : (path === "/installed/session" || path === "/installed/worker")
    ? 8 * 1024 * 1024
    : 64 * 1024

  if (Number(request.headers["content-length"]) > limit) return Effect.succeed(false)
  if (request.method === "GET") return Effect.succeed(true)

  return request.arrayBuffer.pipe(
    Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
    Effect.match({ onFailure: () => false, onSuccess: (body) => body.byteLength <= limit })
  )
}
