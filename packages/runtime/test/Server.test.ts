/**
 * Serving a built web entry: which paths resolve, revalidation and byte ranges. The listener's request body limit.
 */
import { NodeHttpPlatform, NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { ByteSize, ConfigProvider, Effect, FileSystem, Layer } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { createServer } from "node:net"

import { assetDelivery } from "../src/Assets.ts"
import { maxBodySize, server, web } from "../src/Server.ts"

const script = "0123456789"

// Build a `dist/web` output with an asset manifest and serve it the way an app's server does. `web` reads
// `dist/web` from the working directory, so the scope moves into the build root and back.
const serve = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "server-" })
  const dir = root + "/dist/web"

  yield* fs.makeDirectory(dir + "/assets", { recursive: true })
  yield* fs.writeFileString(dir + "/index.html", "<head><title>Entry</title></head>")
  yield* fs.writeFileString(dir + "/icon.svg", "<svg/>")
  yield* fs.writeFileString(dir + "/robots.txt", "User-agent: *")
  yield* fs.writeFileString(dir + "/assets/main-12345678.js", script)
  // Large enough that the build writes compressed sidecars beside it.
  yield* fs.writeFileString(dir + "/assets/vendor-12345678.js", "export const message = \"hello\";\n".repeat(128))
  yield* Effect.promise(() =>
    assetDelivery().writeBundle({ dir }, { "assets/main-12345678.js": {}, "assets/vendor-12345678.js": {} })
  )

  const cwd = process.cwd()
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
  const { handler, dispose } = HttpRouter.toWebHandler(
    web({ icon: "/icon.svg" } as Parameters<typeof web>[0], { history: ["/notes"] }).pipe(
      Layer.provideMerge([NodeServices.layer, NodeHttpPlatform.layer])
    ),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(dispose))

  return (path: string, headers: Record<string, string> = {}) =>
    Effect.promise(() => handler(new Request("http://local" + path, { headers })))
}).pipe(Effect.provide(NodeServices.layer))

const asset = "/assets/main-12345678.js"

describe("Server.web paths", () => {
  it.effect("answers the root and history routes with the entry document", () =>
    Effect.gen(function*() {
      const get = yield* serve

      for (const path of ["/", "/notes", "/notes/7/edit"]) {
        const response = yield* get(path)

        assert.strictEqual(response.status, 200, path)
        assert.include(yield* Effect.promise(() => response.text()), "<title>Entry</title>")
        assert.strictEqual(response.headers.get("cache-control"), "no-cache")
      }
    }))

  it.effect("serves the manifest icon in a sandbox and lets browsers keep it", () =>
    Effect.gen(function*() {
      const response = yield* (yield* serve)("/icon.svg")

      assert.strictEqual(response.status, 200)
      assert.include(response.headers.get("content-security-policy"), "sandbox")
      assert.include(response.headers.get("cache-control"), "stale-while-revalidate")
    }))

  it.effect("refuses every other path, even when the file exists", () =>
    Effect.gen(function*() {
      const get = yield* serve
      const cases = [
        ["a root file other than the icon", "/robots.txt"],
        ["the entry document by name", "/index.html"],
        ["a precompressed sidecar", "/assets/vendor-12345678.js.br"],
        ["a nested assets path", "/assets/nested/main-12345678.js"],
        ["a file under a history route", "/notes/export.csv"],
        ["a route outside history", "/settings"],
        ["a history prefix without a boundary", "/notesx"]
      ]

      for (const [name, path] of cases) {
        assert.strictEqual((yield* get(path)).status, 404, name)
      }
    }))
})

describe("Server.web revalidation", () => {
  it.effect("answers a matching strong, weak or wildcard validator with 304", () =>
    Effect.gen(function*() {
      const get = yield* serve
      const etag = (yield* get(asset)).headers.get("etag")!

      for (const validator of [etag, "W/" + etag, "\"other\", " + etag, "*"]) {
        assert.strictEqual((yield* get(asset, { "if-none-match": validator })).status, 304, validator)
      }
      assert.strictEqual((yield* get(asset, { "if-none-match": "\"other\"" })).status, 200)
    }))
})

describe("Server.web ranges", () => {
  it.effect("returns the requested bytes of a file", () =>
    Effect.gen(function*() {
      const get = yield* serve
      const cases = [
        ["bytes=2-4", "bytes 2-4/10", "234"],
        ["bytes=7-", "bytes 7-9/10", "789"],
        ["bytes=-3", "bytes 7-9/10", "789"],
        ["bytes=8-99", "bytes 8-9/10", "89"]
      ]

      for (const [range, contentRange, body] of cases) {
        const response = yield* get(asset, { range })

        assert.strictEqual(response.status, 206, range)
        assert.strictEqual(response.headers.get("content-range"), contentRange)
        assert.strictEqual(yield* Effect.promise(() => response.text()), body)
      }
    }))

  it.effect("refuses a range that starts past the end", () =>
    Effect.gen(function*() {
      const response = yield* (yield* serve)(asset, { range: "bytes=10-" })

      assert.strictEqual(response.status, 416)
      assert.strictEqual(response.headers.get("content-range"), "bytes */10")
    }))

  it.effect("sends the whole file when If-Range names another version", () =>
    Effect.gen(function*() {
      const response = yield* (yield* serve)(asset, { range: "bytes=2-4", "if-range": "\"stale\"" })

      assert.strictEqual(response.status, 200)
      assert.strictEqual(yield* Effect.promise(() => response.text()), script)
    }))
})

// A port nothing listens on, so the runtime listener can bind it.
const freePort = Effect.callback<number>((resume) => {
  const probe = createServer().listen(0, "127.0.0.1", () => {
    const address = probe.address()
    probe.close(() => resume(Effect.succeed(typeof address === "object" && address ? address.port : 0)))
  })
})

describe("Server.server", () => {
  it.live("answers 413 to a body over the default limit and reads one under it", () =>
    Effect.gen(function*() {
      const port = yield* freePort
      const echo = HttpRouter.add(
        "POST",
        "/echo",
        Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => request.text).pipe(
          Effect.map((text) => HttpServerResponse.text(String(text.length)))
        )
      )
      yield* Layer.build(
        HttpRouter.serve(echo, { disableLogger: true }).pipe(
          Layer.provide(server),
          Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ PORT: String(port) })))
        )
      )

      const post = (bytes: number) =>
        Effect.promise(() =>
          fetch("http://127.0.0.1:" + port + "/echo", { method: "POST", body: "x".repeat(bytes) }).then(
            (response) => response.status,
            () => 0
          )
        )
      const limit = ByteSize.toNumberUnsafe(maxBodySize)

      assert.strictEqual(yield* post(1024), 200)
      assert.strictEqual(yield* post(limit + 1024 * 1024), 413)
    }))
})
