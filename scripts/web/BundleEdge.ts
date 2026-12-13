/**
 * Bundle the edge renderer so the runtime needs no workspace dependencies.
 * @stability unstable
 * @since 0.0.1
 */
import { isBuiltin } from "node:module"
import { build } from "vite"

await build({
  configFile: false,
  publicDir: false,
  resolve: { conditions: ["workspace-source", "node", "import"] },
  build: {
    target: "node26",
    outDir: "scripts/dist",
    emptyOutDir: false,
    lib: { entry: "scripts/web/Render.ts", formats: ["es"], fileName: () => "edge.mjs" },
    rolldownOptions: { platform: "node", external: (id) => isBuiltin(id), output: { codeSplitting: false } }
  }
})
