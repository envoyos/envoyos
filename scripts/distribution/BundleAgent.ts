/**
 * Bundle the host agent so the runtime needs no workspace dependencies.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { isBuiltin } from "node:module"
import process from "node:process"
import { build } from "vite"

const archive = process.argv.includes("--archive")

NodeRuntime.runMain(Effect.tryPromise(() =>
  build({
    configFile: false,
    publicDir: false,
    resolve: { mainFields: ["module", "main"], conditions: ["workspace-source", "node", "import"] },
    build: {
      target: "node26",
      outDir: "scripts/dist",
      emptyOutDir: false,
      lib: {
        entry: archive ? "apps/host/src/ArchiveInventory.ts" : "apps/host/src/Agent.ts",
        formats: ["es"],
        fileName: () => archive ? "archive.mjs" : "agent.mjs"
      },
      rolldownOptions: { platform: "node", external: (id) => isBuiltin(id), output: { codeSplitting: false } }
    }
  })
))
