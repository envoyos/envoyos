/**
 * Build the standalone host CLI without shipping the workspace or node_modules.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect } from "effect"
import { isBuiltin } from "node:module"
import { build } from "vite"

const tag = await Effect.runPromise(Effect.gen(function*() {
  return yield* Config.String("GITHUB_REF_NAME").pipe(Config.withDefault("development"))
}))
await build({
  define: { __OSCTL_VERSION__: JSON.stringify(/^v[0-9]/.test(tag) ? tag.slice(1) : "development") },
  configFile: false,
  publicDir: false,
  resolve: { conditions: ["workspace-source", "node", "import"] },
  build: {
    target: "node26",
    outDir: "scripts/dist",
    emptyOutDir: false,
    copyPublicDir: false,
    minify: false,
    lib: { entry: "scripts/host/Main.ts", formats: ["es"], fileName: () => "osctl.mjs" },
    rolldownOptions: {
      platform: "node",
      external: (id) => isBuiltin(id),
      output: { codeSplitting: false, banner: "#!/usr/bin/env node" }
    }
  }
})
