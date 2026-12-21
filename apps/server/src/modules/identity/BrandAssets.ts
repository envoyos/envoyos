/**
 * Serve only the configured public artwork. Rasterizing also keeps active SVG content out of the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Effect, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import * as Images from "../processing/Images.ts"

/** @internal */
export function brandAssets({ branding }: ServerConfig) {
  const paths = new Map<string, string | null>()
  for (const app of Object.values(branding.apps)) {
    for (const src of [app.logo, app.logoDark, app.icon, app.seoImage]) {
      if (!src?.startsWith("/public/branding/")) continue
      const url = new URL(src, "http://localhost")
      paths.set(url.pathname, url.searchParams.get("v"))
    }
  }
  const cache = new Map<string, { png: Uint8Array; etag: string }>()
  const rasterize = Effect.fn("BrandAssets.rasterize")(function*(pathname: string, size: string) {
    const fs = yield* FileSystem.FileSystem
    const file = yield* fs.realPath(pathname.slice("/public".length))
    if (!file.startsWith("/branding/") || Number((yield* fs.stat(file)).size) > 8 * 1024 * 1024) {
      return undefined
    }
    const source = yield* fs.readFile(file)
    const sharp = yield* Images.sharp
    const png = yield* Effect.tryPromise(() =>
      sharp(source, { limitInputPixels: 16777216 }).resize(
        size
          ? { width: Number(size), height: Number(size), fit: "contain", background: "#00000000" }
          : { width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }
      ).png().toBuffer()
    )
    return { png, etag: "\"" + sha256Hex(png) + "\"" }
  })
  const asset = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const { pathname, searchParams } = new URL(request.url, "http://localhost")
    const size = searchParams.get("size") ?? ""
    const revision = paths.get(pathname)
    if (revision === undefined || !["", "32", "180", "192", "512"].includes(size)) {
      return HttpServerResponse.empty({ status: 404 })
    }
    const key = pathname + "?" + size
    const image = cache.get(key) ?? (yield* rasterize(pathname, size))
    if (!image) return HttpServerResponse.empty({ status: 404 })
    cache.set(key, image)
    return publicPng(
      image,
      request.headers["if-none-match"],
      revision && searchParams.get("v") === revision ? 86400 : 0
    )
  }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 404 }))))
  return Layer.mergeAll(
    HttpRouter.add("GET", "/public/installation.json", Effect.succeed(HttpServerResponse.jsonUnsafe(branding))),
    HttpRouter.add("GET", "/public/branding/*", asset)
  )
}

/** @internal */
export function publicPng(
  image: { png: Uint8Array; etag: string },
  condition: string | undefined,
  maxAge: number
) {
  const headers = {
    etag: image.etag,
    "cache-control": maxAge ? "public, max-age=" + maxAge : "public, no-cache"
  }
  const unchanged = condition?.split(",").some((tag) =>
    tag.trim().replace(/^W\//, "") === image.etag || tag.trim() === "*"
  )
  return unchanged
    ? HttpServerResponse.empty({ status: 304, headers })
    : HttpServerResponse.uint8Array(image.png, { contentType: "image/png", headers })
}
