import { NodeHttpPlatform, NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Layer } from "effect"
import { HttpRouter } from "effect/http"
import { brotliDecompressSync } from "node:zlib"

import { assetDelivery, verifiedAssets } from "../src/Assets.ts"
import { web } from "../src/Server.ts"

it.effect("only freezes emitted assets and refuses a mixed deployment", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped({ prefix: "assets-" })

    yield* fs.makeDirectory(dir + "/assets")
    yield* fs.writeFileString(dir + "/index.html", "<head></head>")
    yield* fs.writeFileString(dir + "/assets/logo-abcdefgh.png", "public")
    yield* fs.writeFileString(dir + "/assets/main-12345678.js", "version A")
    yield* Effect.promise(() => assetDelivery().writeBundle({ dir }, { "assets/main-12345678.js": {} }))

    const { files } = yield* verifiedAssets(dir)

    assert.isFalse(files.get("/assets/logo-abcdefgh.png")?.immutable)
    assert.isTrue(files.get("/assets/main-12345678.js")?.immutable)
    assert.strictEqual(files.get("/assets/main-12345678.js")?.bytes, 9)

    yield* fs.writeFileString(dir + "/assets/main-12345678.js", "version B")
    yield* verifiedAssets(dir).pipe(expectFailure({ _tag: "AssetError", reason: "Mismatch" }))

    yield* fs.writeFileString(dir + "/asset-manifest.json", "{\"release\":1}")
    yield* verifiedAssets(dir).pipe(expectFailure({ _tag: "AssetError", reason: "Malformed" }))
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("writes each landing document with preload links for its own route only", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const dir = yield* fs.makeTempDirectoryScoped({ prefix: "assets-" })
    const chunk = (fileName: string, moduleIds: Array<string>, fields?: object) => ({
      type: "chunk" as const,
      fileName,
      isEntry: false,
      imports: [],
      moduleIds,
      ...fields
    })
    const index = { type: "asset" as const, fileName: "index.html", source: "<head></head>" }
    const bundle: Record<string, Parameters<typeof plugin.generateBundle.handler>[2][string]> = {
      "index.html": index,
      "assets/index-a1b2c3d4.js": chunk("assets/index-a1b2c3d4.js", ["/app/src/client.tsx"], { isEntry: true }),
      "assets/auth-e5f6a7b8.js": chunk("assets/auth-e5f6a7b8.js", ["/app/src/routes/auth.tsx?tsr-split=component"]),
      "assets/routes-c9d0e1f2.js": chunk("assets/routes-c9d0e1f2.js", ["/app/src/routes/index.tsx"])
    }
    const plugin = assetDelivery({ landings: { "auth.html": ["src/routes/auth.tsx"] } })

    plugin.configResolved({ root: "/app" })
    plugin.generateBundle.handler.call(
      {
        emitFile: (file) => {
          bundle[file.fileName] = file
          return file.fileName
        }
      },
      undefined,
      bundle
    )

    yield* fs.makeDirectory(dir + "/assets")
    for (const file of Object.values(bundle)) {
      yield* fs.writeFileString(dir + "/" + file.fileName, file.type === "asset" ? String(file.source) : "chunk")
    }
    yield* Effect.promise(() => plugin.writeBundle({ dir }, bundle))

    const auth = yield* fs.readFileString(dir + "/auth.html")
    const { files } = yield* verifiedAssets(dir)

    assert.deepStrictEqual(auth.match(/<link rel="modulepreload"[^>]*>/g), [
      "<link rel=\"modulepreload\" crossorigin href=\"/assets/auth-e5f6a7b8.js\">"
    ])
    assert.isTrue(files.has("/auth.html"))
    assert.notInclude(yield* fs.readFileString(dir + "/index.html"), "modulepreload")
  }).pipe(Effect.provide(NodeServices.layer)))

it.effect("ships verified brotli sidecars for fingerprinted assets and serves them only without a range", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "assets-" })
    const dir = root + "/dist/web"
    const script = "export const message = \"hello\";\n".repeat(128)

    yield* fs.makeDirectory(dir + "/assets", { recursive: true })
    yield* fs.writeFileString(dir + "/index.html", "<head></head>")
    yield* fs.writeFileString(dir + "/assets/main-12345678.js", script)
    yield* fs.writeFileString(dir + "/assets/small-12345678.js", script.slice(0, 500))
    yield* Effect.promise(() =>
      assetDelivery().writeBundle({ dir }, { "assets/main-12345678.js": {}, "assets/small-12345678.js": {} })
    )

    assert.strictEqual(
      brotliDecompressSync(yield* fs.readFile(dir + "/assets/main-12345678.js.br")).toString(),
      script
    )
    assert.isFalse(yield* fs.exists(dir + "/assets/small-12345678.js.br"))

    const cwd = process.cwd()
    yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
    const { handler, dispose } = HttpRouter.toWebHandler(
      web({ icon: "/assets/icon.svg" } as Parameters<typeof web>[0]).pipe(
        Layer.provideMerge([NodeServices.layer, NodeHttpPlatform.layer])
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const encoded = yield* Effect.promise(() =>
      handler(
        new Request("http://local/assets/main-12345678.js", { headers: { "accept-encoding": "gzip, br" } })
      )
    )
    const ranged = yield* Effect.promise(() =>
      handler(
        new Request("http://local/assets/main-12345678.js", {
          headers: { "accept-encoding": "br", range: "bytes=0-9" }
        })
      )
    )

    assert.strictEqual(encoded.headers.get("content-encoding"), "br")
    assert.strictEqual(encoded.headers.get("vary"), "accept-encoding")
    assert.isNull(ranged.headers.get("content-encoding"))
    assert.strictEqual(yield* Effect.promise(() => ranged.text()), script.slice(0, 10))

    yield* fs.writeFileString(dir + "/assets/main-12345678.js.br", "tampered")
    yield* verifiedAssets(dir).pipe(expectFailure({ _tag: "AssetError", reason: "Mismatch" }))
  }).pipe(Effect.provide(NodeServices.layer)))
