/**
 * Independent static documents for the launcher and internal examples.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { gzipSync } from "node:zlib"
import { build } from "vite"

/**
 * Check compressed asset size before staging local sites.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildSystem = Effect.forEach(["home", "uikit"], (name) => Effect.gen(function*() {
  const result = yield* Effect.tryPromise(() => build({
    root: "apps/" + name,
    configFile: name === "uikit" ? "apps/uikit/vite.config.ts" : false,
    envDir: false,
    resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
    build: { outDir: "dist/web", emptyOutDir: true }
  }))

  if (!("output" in result)) return yield* Effect.fail("Expected a single build for " + name)

  const size = result.output.reduce(
    (sum, item) => sum + gzipSync(item.type === "chunk" ? item.code : item.source).length,
    0
  )
  const limit = name === "home" ? 135000 : 1250000

  if (size > limit) return yield* Effect.fail(name + " exceeds its compressed bundle budget: " + size)
}), { discard: true })
