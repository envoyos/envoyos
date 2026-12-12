/**
 * Independent static documents for the launcher and internal examples.
 * @stability unstable
 * @since 0.0.1
 */
import tailwindcss from "@tailwindcss/vite"
import { Effect } from "effect"
import { gzipSync } from "node:zlib"
import { build } from "vite"

/**
 * Check compressed asset size before staging local sites.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildSystem = Effect.forEach(["home", "console", "uikit"], (name) => Effect.gen(function*() {
  const result = yield* Effect.tryPromise(() => build({
    root: "apps/" + name,
    configFile: name === "uikit" ? "apps/uikit/vite.config.ts" : false,
    envDir: false,
    plugins: name !== "uikit" ? tailwindcss() : [],
    resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
    build: { outDir: "dist/web", emptyOutDir: true }
  }))

  if (!("output" in result)) return yield* Effect.fail("Expected a single build for " + name)

  const initial = new Set<string>()
  const assets = new Map(result.output.map((item) => [item.fileName, item]))

  function visit(file: string) {
    if (initial.has(file)) return
    initial.add(file)

    const chunk = assets.get(file)
    if (chunk?.type === "chunk") chunk.imports.forEach(visit)
  }

  for (const item of result.output) {
    if (item.type === "chunk" && item.isEntry) visit(item.fileName)
  }

  const size = result.output.filter((item) => item.type === "asset" || initial.has(item.fileName)).reduce(
    (sum, item) => sum + gzipSync(item.type === "chunk" ? item.code : item.source).length,
    0
  )
  const limit = name === "home" ? 135000 : 350000

  if (size > limit) return yield* Effect.fail(name + " exceeds its compressed initial bundle budget: " + size)
}), { discard: true })
