/**
 * Serve only the configured public artwork. Rasterizing also keeps active SVG content out of the browser.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Cache, Duration, Effect, Exit, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import * as Images from "../processing/Images.ts"

const sizes = ["", "32", "180", "192", "512"]

/**
 * Serves the configured branding artwork, rasterized to PNG at the allowed sizes, and the public installation branding.
 * @internal
 */
export const brandAssets = ({ branding }: Pick<ServerConfig, "branding">) =>
  Layer.unwrap(Effect.gen(function*() {
    const paths = new Map<string, string | null>()
    for (const app of Object.values(branding.apps)) {
      for (const src of [app.logo, app.logoDark, app.icon, app.seoImage]) {
        if (!src?.startsWith("/public/branding/")) continue
        const url = new URL(src, "http://localhost")
        paths.set(url.pathname, url.searchParams.get("v"))
      }
    }

    // Concurrent requests for one size share a single rasterization. Only a success stays cached.
    const images = yield* Cache.makeWith(
      Effect.fn("BrandAssets.rasterize")(function*(key: string) {
        const [pathname, size] = key.split("?")
        const fs = yield* FileSystem.FileSystem
        const file = yield* fs.realPath(pathname.slice("/public".length))
        if (!file.startsWith("/branding/") || Number((yield* fs.stat(file)).size) > 8 * 1024 * 1024) {
          return undefined
        }
        const source = yield* fs.readFile(file)
        const sharp = yield* Images.sharp
        const png = yield* Effect.tryPromise({
          try: () =>
            sharp(source, { limitInputPixels: 16777216 }).resize(
              size
                ? { width: Number(size), height: Number(size), fit: "contain", background: "#00000000" }
                : { width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }
            ).png().toBuffer(),
          catch: (cause) => new Images.ImageError({ reason: "Encode", cause })
        })
        return { png, etag: "\"" + sha256Hex(png) + "\"" }
      }),
      {
        capacity: Math.max(paths.size * sizes.length, 1),
        timeToLive: (exit) => Exit.isSuccess(exit) ? Duration.infinity : Duration.zero
      }
    )

    const asset = Effect.gen(function*() {
      const request = yield* HttpServerRequest.HttpServerRequest
      const { pathname, searchParams } = new URL(request.url, "http://localhost")
      const size = searchParams.get("size") ?? ""
      const revision = paths.get(pathname)
      if (revision === undefined || !sizes.includes(size)) {
        return HttpServerResponse.empty({ status: 404 })
      }
      const image = yield* Cache.get(images, pathname + "?" + size)
      if (!image) return HttpServerResponse.empty({ status: 404 })
      return publicPng(
        image,
        request.headers["if-none-match"],
        revision && searchParams.get("v") === revision ? 86400 : 0
      )
    }).pipe(
      Effect.catchIf(
        (error) => error._tag === "PlatformError" && error.reason._tag === "NotFound",
        () => Effect.succeed(HttpServerResponse.empty({ status: 404 }))
      ),
      Effect.tapCause((cause) => Effect.logError("Brand asset failed", cause)),
      Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 500 })))
    )

    return Layer.mergeAll(
      HttpRouter.add("GET", "/public/installation.json", Effect.succeed(HttpServerResponse.jsonUnsafe(branding))),
      HttpRouter.add("GET", "/public/branding/*", asset)
    )
  }))

/**
 * Returns a cacheable PNG response, or 304 when the request's `If-None-Match` matches the image's ETag.
 * @internal
 */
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
