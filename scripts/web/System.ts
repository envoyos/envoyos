/**
 * Independent static documents for the launcher and internal examples.
 * @stability unstable
 * @since 0.0.1
 */
import { assetDelivery } from "@envoyos/runtime/Server"
import { Config, Console, Effect } from "effect"
import { resolve } from "node:path"
import { gzipSync } from "node:zlib"
import { build } from "vite"

/** @internal The live checkout serves Home, Console and Share through Vite. */
export const buildKit = Effect.tryPromise(() => build({
  root: "apps/uikit",
  configFile: "apps/uikit/vite.config.ts"
})).pipe(Effect.asVoid)

// Modules the first screen of each app needs. Their chunks and static imports count toward the budget, because the
// browser fetches them before the landing route renders. TanStack splits route files into `?tsr-split` modules.
const landing: Record<string, ReadonlyArray<string>> = {
  home: ["src/routes/__root.tsx", "src/routes/index.tsx"],
  console: ["src/routes/__root.tsx", "src/routes/_app.tsx", "src/routes/_app/index.tsx"],
  share: [],
  uikit: []
}

// Compressed bytes of the entry and landing route closure, measured plus 2%. Phase 11 lowers Home to 250 KB and
// Console to 150 KB. Raise a limit only with a measured reason. Share grew 9.4 KB when it moved to the typed
// HttpApiClient for its identity and storage calls. Console grew 2.9 KB with the search embedding model screens,
// because the Data skeletons render the real Search screen on every page (phase 11 splits them).
const budgets: Record<string, number> = {
  home: 560606,
  share: 208611,
  console: 764864,
  uikit: 314489
}

/**
 * Check compressed asset size of each app's first screen before staging local sites.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildSystem = Effect.forEach(Object.keys(budgets), (name) => Effect.gen(function*() {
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
  const routes = landing[name].map((file) => resolve("apps/" + name, file))
  const isLanding = (id: string | null) => id !== null && routes.includes(id.split("?")[0])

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
    for (const chunk of result.output) {
      if (chunk.type === "chunk" && (isLanding(chunk.facadeModuleId) || chunk.moduleIds.some(isLanding))) {
        visit(chunk.fileName)
      }
    }

    // Browsers select font subsets by script. Count the initial HTML, JS and CSS once per document.
    const document = item.name + ".html"
    const size = result.output.filter((item) => item.fileName === document || initial.has(item.fileName)).reduce(
      (sum, item) => sum + gzipSync(item.type === "chunk" ? item.code : item.source).length,
      0
    )
    yield* Console.log(name + " " + document + " first screen: " + size + " bytes compressed, limit " + budgets[name])

    if (size > budgets[name]) return yield* Effect.fail(name + " exceeds its compressed initial bundle budget: " + size)
  }
}), { discard: true })
