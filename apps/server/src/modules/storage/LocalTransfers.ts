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
  const headers = {
    "accept-ranges": "bytes",
    "content-disposition": contentDisposition("attachment", grant.name),
    "content-type": "application/octet-stream",
    "x-content-type-options": "nosniff"
  }

  // One `bytes=start-end` or `bytes=start-` range. Any other form is ignored and the whole file is sent, as RFC 9110
  // allows.
  const range = /^bytes=(\d{1,16})-(\d{0,16})$/.exec(request.headers.range ?? "")
  if (!range) {
    return HttpServerResponse.stream(local.read(grant.key), { headers: { ...headers, "content-length": String(size) } })
  }

  const start = Number(range[1])
  const end = Math.min(range[2] ? Number(range[2]) : size - 1, size - 1)
  if (start > end) {
    return HttpServerResponse.empty({ status: 416, headers: { ...headers, "content-range": "bytes */" + size } })
  }

  return HttpServerResponse.stream(local.read(grant.key, { start, end }), {
    status: 206,
    headers: {
      ...headers,
      "content-length": String(end - start + 1),
      "content-range": "bytes " + start + "-" + end + "/" + size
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
