/**
 * Independent static documents for the launcher and internal examples.
 * @stability unstable
 * @since 0.0.1
 */
import { assetDelivery } from "@envoyos/runtime/Server"
import { Config, Effect } from "effect"
import { gzipSync } from "node:zlib"
import { build } from "vite"

/** @internal The live checkout serves Home, Console and Share through Vite. */
export const buildKit = Effect.tryPromise(() => build({
  root: "apps/uikit",
  configFile: "apps/uikit/vite.config.ts"
})).pipe(Effect.asVoid)

/**
 * Check compressed asset size before staging local sites.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildSystem = Effect.forEach(["home", "share", "console", "uikit"], (name) => Effect.gen(function*() {
  const releaseKey = yield* Config.String("RELEASE_PUBLIC_KEY").pipe(Config.withDefault(""))
  const result = yield* Effect.tryPromise(() => build({
    define: name === "home" ? { __WALLPAPER_RELEASE_KEY__: JSON.stringify(releaseKey) } : {},
    plugins: name === "uikit" ? [] : [assetDelivery()],
    root: "apps/" + name,
    configFile: "apps/" + name + "/vite.config.ts"
  }))

  if (!("output" in result)) return yield* Effect.fail("Expected a single build for " + name)

  const initial = new Set<string>()
  const assets = new Map(result.output.map((item) => [item.fileName, item]))

  function visit(file: string) {
    if (initial.has(file)) return
    initial.add(file)

    const chunk = assets.get(file)
    if (chunk?.type !== "chunk") return

    chunk.imports.forEach(visit)
    chunk.viteMetadata?.importedCss.forEach(visit)
  }

  for (const item of result.output) {
    if (item.type !== "chunk" || !item.isEntry) continue
    initial.clear()
    visit(item.fileName)

    // Browsers select font subsets by script. Count the initial HTML, JS and CSS once per document.
    const document = item.name + ".html"
    const size = result.output.filter((item) => item.fileName === document || initial.has(item.fileName)).reduce(
      (sum, item) => sum + gzipSync(item.type === "chunk" ? item.code : item.source).length,
      0
    )
    const limit = name === "home" ? 250 * 1024 : 350000

    if (size > limit) return yield* Effect.fail(name + " exceeds its compressed initial bundle budget: " + size)
  }
}), { discard: true })
