/**
 * Browser bundle entry point for the authentication and sharing hosts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeFileSystem, NodeRuntime } from "@effect/platform-node"
import { Effect, FileSystem } from "effect"
import { build } from "vite"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  for (const name of ["auth", "share"]) {
    yield* Effect.tryPromise(() => build({
      root: "apps/" + name,
      configFile: "apps/" + name + "/vite.config.ts"
    }))
    const html = yield* fs.readFileString("apps/" + name + "/index.html")
    yield* fs.writeFileString(
      "apps/server/dist/browser/" + name + ".html",
      html.replace("/src/client.tsx", "/browser.js")
    )
  }
}).pipe(Effect.provide(NodeFileSystem.layer), NodeRuntime.runMain)
