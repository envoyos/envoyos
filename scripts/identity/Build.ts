/**
 * Browser bundle entry point for the authentication and sharing hosts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime } from "@effect/platform-node"
import { Effect } from "effect"
import { build } from "vite"

Effect.gen(function*() {
  for (const [name, path] of [["auth", "identity/src/passkeys"], ["share", "sharing/src"]]) {
    yield* Effect.tryPromise(() => build({
      configFile: false,
      resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
      envDir: false,
      build: {
        outDir: "apps/server/dist/browser",
        emptyOutDir: false,
        lib: { entry: "core/" + path + "/Browser.ts", formats: ["es"], fileName: () => name + ".js" }
      }
    }))
  }
}).pipe(NodeRuntime.runMain)
