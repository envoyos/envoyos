/**
 * Browser bundle entry point for the authentication and sharing hosts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeFileSystem, NodeRuntime } from "@effect/platform-node"
import { Effect, FileSystem } from "effect"
import { build } from "vite"

import { identityBundle } from "./Vite.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  for (const name of ["auth", "share"]) {
    const account = name === "auth"
    const root = account ? "apps/home" : "apps/share"

    yield* Effect.tryPromise(() => build({
      root,
      configFile: root + "/vite.config.ts",
      mode: "identity",
      ...(account ? { build: identityBundle("auth") } : {})
    }))

    const html = yield* fs.readFileString(root + (account ? "/auth.html" : "/index.html"))
    yield* fs.writeFileString(
      "apps/server/dist/browser/" + name + ".html",
      account ? html.replace("/src/auth.tsx", "/auth/browser.js") : html.replace("/src/client.tsx", "/browser.js")
    )
  }
}).pipe(Effect.provide(NodeFileSystem.layer), NodeRuntime.runMain)
