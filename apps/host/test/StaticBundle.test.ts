/**
 * Static app bundles: only bounded public assets, without links or server credentials.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { Effect, FileSystem } from "effect"

import { staticFiles } from "../src/StaticBundle.ts"

layer(NodeServices.layer)("StaticBundle", (it) => {
  it.effect("only accepts bounded public assets without links or server credentials", () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      yield* fs.makeDirectory("research/scratchpad", { recursive: true })
      const cwd = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad", prefix: "static-" })
      const index = cwd + "/index.html"
      yield* fs.writeFileString(index, "<main>Utility</main>")
      yield* fs.makeDirectory(cwd + "/assets")
      const script = cwd + "/assets/index-abcdefgh.js"
      yield* fs.writeFileString(script, "export {}")
      assert.strictEqual((yield* staticFiles(cwd)).length, 2)

      // A credential names the offending file. Every other refusal names the bundle directory.
      const invalid = { _tag: "HostStateInvalid", file: cwd }
      yield* fs.writeFileString(script, "process.env.DATABASE_URL")
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), {
        _tag: "HostStateInvalid",
        file: "assets/index-abcdefgh.js"
      })

      yield* fs.remove(script)
      yield* fs.symlink(index, script)
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(script)
      yield* fs.writeFileString(cwd + "/assets/main.js", "export {}")
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)

      yield* fs.remove(cwd + "/assets/main.js")
      yield* fs.truncate(index, 16777217)
      assert.containsSubset(yield* Effect.flip(staticFiles(cwd)), invalid)
    }))
})
