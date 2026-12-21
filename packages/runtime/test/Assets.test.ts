import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"

import { assetDelivery, verifiedAssets } from "../src/Assets.ts"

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
