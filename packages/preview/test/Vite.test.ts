/**
 * The preview bundle ships only in builds that ask for it.
 */
import { assert, layer } from "@effect/vitest"
import { Context, Effect, Layer } from "effect"
import { build, type Rolldown } from "vite"

import { previewBundle } from "../src/Vite.ts"

// Browser package tests may not import `node:path`.
const root = decodeURIComponent(new URL("bundle", import.meta.url).pathname)

const files = (mode: string) =>
  Effect.promise(() =>
    build({
      configFile: false,
      logLevel: "silent",
      root,
      mode,
      plugins: [previewBundle({ entry: root + "/src/preview/root.ts", plugins: [] })],
      build: { write: false }
    })
  ).pipe(
    Effect.map((result) =>
      ("output" in result ? result.output : []) as ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset>
    )
  )

const code = (output: ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset>) =>
  output.map((file) => file.type === "chunk" ? file.code : String(file.source)).join("\n")

// Both builds run once before the tests, so each test times only its assertions.
class Builds extends Context.Service<Builds, {
  readonly production: ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset>
  readonly preview: ReadonlyArray<Rolldown.OutputChunk | Rolldown.OutputAsset>
}>()("test/Builds") {}

const builds = Layer.effect(Builds, Effect.all({ production: files("production"), preview: files("preview") }))

layer(builds, { timeout: "60 seconds" })("Preview bundle", (it) => {
  it.effect("leaves the preview out of a production build", () =>
    Effect.gen(function*() {
      const output = (yield* Builds).production

      assert.deepStrictEqual(output.filter((file) => file.fileName.startsWith("assets/preview-")), [])
      assert.notInclude(code(output), "the preview world")
      assert.include(code(output), "This build leaves out the preview")
    }))

  it.effect("emits the preview bundle in preview mode and imports it by URL", () =>
    Effect.gen(function*() {
      const output = (yield* Builds).preview
      const preview = output.filter((file) => file.fileName.startsWith("assets/preview-"))
      const page = output.find((file) => file.type === "chunk" && file.isEntry)

      assert.strictEqual(preview.length, 1)
      assert.include(code(preview), "the preview world")
      assert.include(page?.type === "chunk" ? page.code : "", "/" + preview[0]!.fileName)
    }))
})
