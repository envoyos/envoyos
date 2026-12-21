/**
 * Bundle the host agent so the runtime needs no workspace dependencies.
 * @stability unstable
 * @since 0.0.1
 */
import { isBuiltin } from "node:module"
import { build } from "vite"

const archive = process.argv.includes("--archive")

await build({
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
