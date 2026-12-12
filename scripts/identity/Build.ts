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
  for (const name of ["auth", "share"]) {
    yield* Effect.tryPromise(() => build({
      root: "apps/" + name,
      configFile: "apps/" + name + "/vite.config.ts"
    }))
  }
}).pipe(NodeRuntime.runMain)
