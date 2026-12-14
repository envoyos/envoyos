/**
 * Composable Node HTTP layers for independent applications.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import type { Manifest } from "@envoyos/sdk/Application"
import { Config, Effect, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

/**
 * Bind to loopback until HOST is set. Closing the scope drains in-flight requests.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const server = Layer.unwrap(Effect.gen(function*() {
  const host = yield* Config.NonEmptyString("HOST").pipe(Config.withDefault("127.0.0.1"))
  const port = yield* Config.Port("PORT").pipe(Config.withDefault(4100))

  return NodeHttpServer.layer(createServer, { host, port })
}))

/**
 * Expose application identity only after the router has acquired its dependencies.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const health = ({ id, version, format }: Manifest) =>
  HttpRouter.add("GET", "/health", HttpServerResponse.jsonUnsafe({ id, version, format, ready: true }))

/**
 * Serve a built Vite entry and its flat assets directory alongside same-origin API routes.
 * @stability unstable
 * @category routes
 * @since 0.0.1
 */
export const web = ({ icon }: Manifest, options?: { readonly history?: ReadonlyArray<string> }) => {
  const index = HttpServerResponse.file("dist/web/index.html", {
    contentType: "text/html; charset=utf-8",
    headers: {
      "x-robots-tag": "noindex, nofollow",
      "cache-control": "no-cache",
      "content-security-policy": "frame-ancestors 'none'; base-uri 'none'"
    }
  }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 503 }))))

  return Layer.mergeAll(
    icon ?
      HttpRouter.add(
        "GET",
        `/${icon.slice(1)}`,
        HttpServerResponse.file("dist/web" + icon, {
          contentType: icon.endsWith(".svg") ? "image/svg+xml" : icon.endsWith(".webp") ? "image/webp" : "image/png",
          headers: {
            "x-content-type-options": "nosniff",
            "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox"
          }
        }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 404 }))))
      ) :
      Layer.empty,
    HttpRouter.add("GET", "/", index),
    options?.history?.length ?
      HttpRouter.add(
        "GET",
        "/*",
        Effect.gen(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest
          const path = new URL(request.url, "https://local").pathname

          if (!options.history?.some((root) => path === root || path.startsWith(root + "/"))) {
            return HttpServerResponse.empty({ status: 404 })
          }

          return yield* index
        })
      ) :
      Layer.empty,
    HttpRouter.add(
      "GET",
      "/assets/:file",
      Effect.gen(function*() {
        const { file } = yield* HttpRouter.params
        const types: Record<string, string> = {
          js: "text/javascript",
          css: "text/css",
          svg: "image/svg+xml",
          png: "image/png",
          woff2: "font/woff2",
          webp: "image/webp",
          webmanifest: "application/manifest+json"
        }
        const ext = file && /^[a-zA-Z0-9_.-]+\.(js|css|svg|png|woff2|webp|webmanifest)$/.exec(file)?.[1]
        if (!ext) return HttpServerResponse.empty({ status: 404 })
        return yield* HttpServerResponse.file("dist/web/assets/" + file, {
          contentType: types[ext],
          headers: { "x-content-type-options": "nosniff" }
        }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 404 }))))
      })
    )
  )
}
