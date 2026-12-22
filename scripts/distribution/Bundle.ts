/**
 * Build the unified CLI without shipping the workspace or node_modules.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { platformVersion } from "@envoyos/protocol/Version"
import { Effect } from "effect"
import { isBuiltin } from "node:module"
import process from "node:process"
import { build } from "vite"

import { publisher } from "./Publisher.ts"

const bundle = Effect.gen(function*() {
  const release = process.argv.includes("--release") ? yield* publisher : undefined

  yield* Effect.tryPromise(() =>
    build({
      define: {
        __CLI_VERSION__: JSON.stringify(release?.version ?? platformVersion),
        __PUBLISHER_PEM__: JSON.stringify(release?.pem ?? ""),
        __DEFAULT_FEED__: JSON.stringify(release?.feed ?? ""),
        __INSTALL_SCRIPT__: JSON.stringify(release?.installer ?? "")
      },
      configFile: false,
      publicDir: false,
      resolve: { conditions: ["workspace-source", "node", "import"] },
      build: {
        target: "node26",
        outDir: "scripts/dist",
        emptyOutDir: false,
        copyPublicDir: false,
        minify: false,
        lib: {
          entry: "apps/cli/src/Main.ts",
          formats: ["es"],
          fileName: () => release ? "envoyos-release.mjs" : "envoyos.mjs"
        },
        rolldownOptions: {
          platform: "node",
          external: (id) => isBuiltin(id),
          output: { codeSplitting: false }
        }
      }
    })
  )
})

NodeRuntime.runMain(bundle.pipe(Effect.provide(NodeServices.layer)))
