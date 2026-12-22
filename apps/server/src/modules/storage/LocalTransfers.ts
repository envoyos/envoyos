/**
 * Browser transfers signed by the private disk provider.
 * @stability unstable
 * @since 0.0.1
 */
import { contentDisposition } from "@envoyos/storage/ContentDisposition"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Layer, Stream } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

const forbidden = HttpServerResponse.empty({ status: 403 })
const transfer = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const { local } = yield* StorageProvider
  if (!local) return HttpServerResponse.empty({ status: 404 })
  const token = new URL(request.url, local.origin).searchParams.get("grant")
  if (!token) return forbidden
  const grant = yield* local.authorize(token, request.method)
  if (grant.method === "PUT") {
    // Compare the declared size first so a mismatched upload is refused before any byte is read.
    if (request.headers["content-length"] !== String(grant.size)) return forbidden

    const body = new Uint8Array(yield* request.arrayBuffer)
    if (body.byteLength !== grant.size) return forbidden
    yield* local.publish(grant.key, Stream.succeed(body))
    return HttpServerResponse.empty({ status: 200 })
  }
  const { size } = yield* local.head(grant.key)
  return HttpServerResponse.stream(local.read(grant.key), {
    headers: {
      "content-disposition": contentDisposition("attachment", grant.name),
      "content-type": "application/octet-stream",
      "x-content-type-options": "nosniff",
      "content-length": String(size)
    }
  })
}).pipe(Effect.catch((error) =>
  Effect.succeed(
    error._tag === "ProviderError"
      ? error.reason === "Unavailable" ? HttpServerResponse.empty({ status: 503 }) : forbidden
      : HttpServerResponse.empty({ status: 400 })
  )
))

/**
 * The routes that serve signed downloads and uploads for the private disk provider.
 * @internal
 */
export const localTransfers = Layer.mergeAll(
  HttpRouter.add("GET", "/public/files", transfer),
  HttpRouter.add("PUT", "/public/files", transfer)
)
