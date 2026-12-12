/**
 * Build products into separate directories under the local static volume.
 * @stability unstable
 * @since 0.0.1
 */
import { registeredApplications } from "@envoyos/protocol/Application"
import { Effect, Path } from "effect"
import { build } from "vite"

/**
 * Rebuild one registered frontend or all selected web products.
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildProducts = Effect.fnUntraced(function*(selected?: string) {
  const path = yield* Path.Path
  const apps = registeredApplications("envoyos.localhost").filter((app) =>
    app.capabilities?.includes("web") && (!selected || app.id === selected)
  )

  if (selected && !apps.length) return yield* Effect.fail("No registered web application: " + selected)

  for (const app of apps) {
    yield* Effect.tryPromise(() => build({
      root: "modules/" + app.id + "/web",
      envDir: false,
      configFile: false,
      resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
      build: { outDir: path.resolve("dist", "products", app.id), emptyOutDir: true }
    }))
  }
})
