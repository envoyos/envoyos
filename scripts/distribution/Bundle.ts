/**
 * Build the unified CLI without shipping the workspace or node_modules.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeServices } from "@effect/platform-node"
import { Effect } from "effect"
import { isBuiltin } from "node:module"
import process from "node:process"
import { build } from "vite"

import { publisher } from "./Publisher.ts"

const release = process.argv.includes("--release")
  ? await Effect.runPromise(publisher.pipe(Effect.provide(NodeServices.layer)))
  : undefined

await build({
  define: {
    __CLI_VERSION__: JSON.stringify(release?.version ?? "development"),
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
      fileName: () => release ? "personal-os-release.mjs" : "personal-os.mjs"
    },
    rolldownOptions: {
      platform: "node",
      external: (id) => isBuiltin(id),
      output: { codeSplitting: false }
    }
  }
})
