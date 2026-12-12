/**
 * Browser bundle entry point for the authentication and sharing hosts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import tailwindcss from "@tailwindcss/vite"
import { Effect } from "effect"
import { build } from "vite"

Effect.gen(function*() {
  for (const name of ["auth", "share"]) {
    yield* Effect.tryPromise(() => build({
      configFile: false,
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
      envDir: false,
      plugins: tailwindcss(),
      build: {
        outDir: "apps/server/dist/browser",
        emptyOutDir: false,
        rolldownOptions: { output: { codeSplitting: false } },
        lib: {
          entry: "apps/" + name + "/src/Browser.ts",
          cssFileName: name,
          formats: ["es"],
          fileName: () => name + ".js"
        }
      }
    }))
  }
}).pipe(NodeRuntime.runMain)
