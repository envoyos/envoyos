/**
 * Composable Node HTTP layers for independent applications.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import type { Manifest } from "@envoyos/sdk/Manifest"
import { ByteSize, Effect, Layer } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import { sidecars, verifiedAssets } from "./Assets.ts"
import * as RuntimeConfig from "./RuntimeConfig.ts"

export { assetDelivery, AssetError, verifiedAssets } from "./Assets.ts"
export { type BuildAsset, type BuildChunk, type LandingGraph, landingGraph } from "./Landing.ts"

/**
 * The largest request body a route reads by default, 8 MiB. A larger body fails the read with `413`. A route that needs
 * more or less provides `HttpIncomingMessage.MaxBodySize` around its handler.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maxBodySize = ByteSize.bytes(8 * 1024 * 1024)

/**
 * Bind to loopback until HOST is set. Closing the scope drains in-flight requests. Request bodies are capped at
 * {@link maxBodySize}. A client has 30 seconds to send its headers and 2 minutes to send the whole request.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = Layer.unwrap(Effect.gen(function*() {
  const { host, port } = yield* RuntimeConfig.listener

  return Layer.merge(
    NodeHttpServer.layer(() => createServer({ headersTimeout: 30_000, requestTimeout: 120_000 }), { host, port }),
    Layer.succeed(HttpIncomingMessage.MaxBodySize, maxBodySize)
  )
}))

export { health } from "./Readiness.ts"

// Codings an `Accept-Encoding` header allows. A coding with `q=0` is refused.
const acceptedEncodings = (header: string | undefined) =>
  new Set(
    (header ?? "").split(",").flatMap((part) => {
      const [name, ...parameters] = part.trim().toLowerCase().split(";")
      const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith("q="))
      return name && Number(quality?.slice(2) ?? 1) > 0 ? [name] : []
    })
  )

/**
 * Serve a built Vite entry and its flat assets directory alongside same-origin API routes. Building the layer fails with
 * `AssetError` when `dist/web` does not match its asset manifest. A fingerprinted file is served from its brotli or gzip
 * sidecar when `Accept-Encoding` allows one and the request has no `Range`.
 *
 * Only three kinds of path are served: `/` and each `history` root (with its subpaths that have no dot) answer with
 * `index.html`, the manifest `icon` answers with itself, and `/assets/<name>` answers with that flat asset. Every other
 * file in `dist/web`, including other root files such as `robots.txt`, and every compressed sidecar answers 404 with
 * `cache-control: no-store`. Put a file the browser must fetch under `assets/`.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const web = (
  { icon }: Manifest,
  options?: { readonly history?: ReadonlyArray<string> }
) => Layer.unwrap(Effect.gen(function*() {
  const { files, release } = yield* verifiedAssets("dist/web")
  const serve = Effect.gen(function*() {
    const request = yield* HttpServerRequest.HttpServerRequest
    const path = new URL(request.url, "https://local").pathname
    const navigation = path === "/" ||
      (!path.includes(".") && options?.history?.some((root) => path === root || path.startsWith(root + "/")))
    const target = navigation ? "/index.html" : path
    const file = files.get(target)
    const direct = !navigation && path !== icon && !/^\/assets\/[\w.-]+$/.test(path)
    if (!file || direct || sidecars.some(({ suffix }) => path.endsWith(suffix))) {
      return HttpServerResponse.empty({ status: 404, headers: { "cache-control": "no-store" } })
    }

    // A sidecar never answers a range request, because a range counts bytes of the original file.
    const accepted = acceptedEncodings(request.headers["accept-encoding"])
    const available = file.immutable ? sidecars.filter(({ suffix }) => files.has(target + suffix)) : []
    const sidecar = request.headers.range ? undefined : available.find(({ encoding }) => accepted.has(encoding))
    const etag = "\"" + file.sha256 + (sidecar ? "-" + sidecar.encoding : "") + "\""
    const headers = {
      etag,
      ...available.length ? { vary: "accept-encoding" } : {},
      "accept-ranges": "bytes",
      "x-asset-release": release,
      "x-content-type-options": "nosniff",
      // Home draws the icon on every visit. An old one shows for a moment while the browser fetches a changed one.
      "cache-control": file.immutable
        ? "public, max-age=31536000, immutable"
        : path === icon
        ? "public, max-age=86400, stale-while-revalidate=2592000"
        : "no-cache",
      ...navigation ?
        { "x-robots-tag": "noindex, nofollow", "content-security-policy": "frame-ancestors 'none'; base-uri 'none'" } :
        path === icon
        ? { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" }
        : {}
    }
    if (
      request.headers["if-none-match"]?.split(",").some((value) =>
        ["*", etag].includes(value.trim().replace(/^W\//, ""))
      )
    ) {
      return HttpServerResponse.empty({ status: 304, headers })
    }

    const range = request.headers.range?.match(/^bytes=(\d*)-(\d*)$/)
    const partial = range && (range[1] || range[2]) &&
      (!request.headers["if-range"] || request.headers["if-range"] === etag)
    const start = partial ? range[1] ? Number(range[1]) : Math.max(file.bytes - Number(range[2]), 0) : 0
    const end = partial && range[1] && range[2] ? Math.min(Number(range[2]) + 1, file.bytes) : file.bytes
    if (partial && start >= end) {
      return HttpServerResponse.empty({ status: 416, headers: { "content-range": "bytes */" + file.bytes } })
    }

    return yield* HttpServerResponse.file("dist/web" + target + (sidecar?.suffix ?? ""), {
      contentType: file.type,
      ...partial ? { status: 206, offset: start, bytesToRead: end - start } : {}
    }).pipe(
      Effect.map((response) => HttpServerResponse.setHeaders(response, {
        ...headers,
        ...sidecar ? { "content-encoding": sidecar.encoding } : {},
        ...partial ? { "content-range": "bytes " + start + "-" + (end - 1) + "/" + file.bytes } : {}
      })),
      Effect.tapCause((cause) =>
        Effect.logError("Asset delivery failed", cause).pipe(Effect.annotateLogs({ reason: "AssetRead", path: target }))
      ),
      Effect.catch(() =>
        Effect.succeed(HttpServerResponse.empty({ status: 503, headers: { "cache-control": "no-store" } }))
      )
    )
  })
  return Layer.mergeAll(HttpRouter.add("GET", "/", serve), HttpRouter.add("GET", "/*", serve))
}))
