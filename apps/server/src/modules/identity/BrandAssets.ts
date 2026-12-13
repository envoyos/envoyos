/**
 * Serve only the configured public artwork. Rasterizing also keeps active SVG content out of the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import sharp from "sharp"

import type { ServerConfig } from "../../config/ServerConfig.ts"

/** @internal */
export function brandAssets({ branding }: ServerConfig) {
  const paths = new Set(
    Object.values(branding.apps).flatMap((app) => [app.logo, app.logoDark, app.icon, app.seoImage]).map((path) =>
      path?.split("?")[0]
    )
  )
  const cache = new Map<string, Uint8Array>()
  const asset = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const { pathname, searchParams } = new URL(request.url, "http://localhost")
    const size = searchParams.get("size") ?? ""
    if (!paths.has(pathname) || !["", "32", "180", "192", "512"].includes(size)) {
      return HttpServerResponse.empty({ status: 404 })
    }
    const key = pathname + "?" + size
    const cached = cache.get(key)
    if (cached) return HttpServerResponse.uint8Array(cached, { contentType: "image/png" })
    const fs = yield* FileSystem.FileSystem
    const file = yield* fs.realPath(pathname.slice("/public".length))
    if (!file.startsWith("/branding/") || Number((yield* fs.stat(file)).size) > 8 * 1024 * 1024) {
      return HttpServerResponse.empty({ status: 404 })
    }
    const source = yield* fs.readFile(file)
    const png = yield* Effect.tryPromise(() =>
      sharp(source, { limitInputPixels: 16777216 }).resize(
        size
          ? { width: Number(size), height: Number(size), fit: "contain", background: "#00000000" }
          : { width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }
      ).png().toBuffer()
    )
    cache.set(key, png)
    return HttpServerResponse.uint8Array(png, { contentType: "image/png" })
  }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 404 }))))
  return Layer.mergeAll(
    HttpRouter.add("GET", "/public/installation.json", Effect.succeed(HttpServerResponse.jsonUnsafe(branding))),
    HttpRouter.add("GET", "/public/branding/*", asset)
  )
}
