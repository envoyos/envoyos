/**
 * Tests branding artwork rasterization and its missing-file and failure responses.
 */
import { assert, it } from "@effect/vitest"
import { resolveBranding } from "@envoyos/protocol/Branding"
import { ByteSize, Cause, Effect, FileSystem, Layer, Logger, PlatformError, Result } from "effect"
import { HttpRouter } from "effect/http"
import sharp from "sharp"

import { brandAssets } from "../../src/modules/identity/BrandAssets.ts"

const branding = Result.getOrThrow(
  resolveBranding({ OS_ICON: "/branding/logo.png", HOME_LOGO: "/branding/broken.png" })
)

const serve = Effect.fnUntraced(function*(files: Layer.Layer<FileSystem.FileSystem>) {
  const failures: Array<string> = []
  const capture = Logger.make<unknown, void>(({ message, cause }) => {
    if (Cause.hasFails(cause)) failures.push(String(message))
  })
  const api = HttpRouter.toWebHandler(
    brandAssets({ branding }).pipe(Layer.provideMerge(Layer.mergeAll(files, Logger.layer([capture])))),
    { disableLogger: true }
  )
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const get = (path: string) => Effect.promise(() => api.handler(new Request("https://example.org" + path)))

  return { get, failures }
})

it.effect("rasterizes concurrent requests for one asset once", () =>
  Effect.gen(function*() {
    const png = yield* Effect.promise(() =>
      sharp({ create: { width: 4, height: 4, channels: 4, background: "#ff0000" } }).png().toBuffer()
    )
    let reads = 0
    const { get } = yield* serve(FileSystem.layerNoop({
      realPath: (path) => Effect.succeed(path),
      stat: () => Effect.succeed({ size: ByteSize.bytes(png.length) } as FileSystem.File.Info),
      readFile: () =>
        Effect.sync(() => {
          reads++
          return new Uint8Array(png)
        })
    }))

    const responses = yield* Effect.all([
      get("/public/branding/logo.png?size=32"),
      get("/public/branding/logo.png?size=32")
    ], {
      concurrency: "unbounded"
    })

    assert.deepStrictEqual(responses.map((response) => response.status), [200, 200])
    assert.strictEqual(reads, 1)
  }))

it.effect("answers a missing file with 404 and logs any other failure", () =>
  Effect.gen(function*() {
    const { get, failures } = yield* serve(FileSystem.layerNoop({
      realPath: (path) =>
        Effect.fail(PlatformError.systemError({
          _tag: path.endsWith("logo.png") ? "NotFound" : "PermissionDenied",
          module: "FileSystem",
          method: "realPath"
        }))
    }))

    assert.strictEqual((yield* get("/public/branding/logo.png")).status, 404)
    assert.strictEqual((yield* get("/public/branding/broken.png")).status, 500)
    assert.deepStrictEqual(failures, ["Brand asset failed"])
  }))
