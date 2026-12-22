import { NodeServices } from "@effect/platform-node"
import { Context, Data, Effect, FileSystem, Layer, Path } from "effect"
import { isBuiltin } from "node:module"
import { build } from "vite"

export class CliBuildError extends Data.TaggedError("CliBuildError")<{ readonly cause: unknown }> {}

/**
 * The workspace CLI, bundled once per test file. A bundle starts in a fraction of the time Node needs to strip the
 * types of every workspace source, and the CLI tests spawn it many times. It sets none of the release defines, so it
 * behaves like `apps/cli/src/Main.ts` run from source.
 */
export class Cli extends Context.Service<Cli, { readonly entry: string }>()("test/Cli") {
  static readonly layer = Layer.effect(
    Cli,
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-cli-" })

      yield* Effect.tryPromise({
        try: () =>
          build({
            configFile: false,
            publicDir: false,
            logLevel: "silent",
            resolve: { conditions: ["workspace-source", "node", "import"] },
            build: {
              target: "node26",
              outDir: directory,
              copyPublicDir: false,
              minify: false,
              lib: { entry: path.resolve("apps/cli/src/Main.ts"), formats: ["es"], fileName: () => "envoyos.mjs" },
              rolldownOptions: {
                platform: "node",
                external: (id) => isBuiltin(id),
                output: { codeSplitting: false }
              }
            }
          }),
        catch: (cause) => new CliBuildError({ cause })
      })

      // Tests spawn the CLI dozens of times. Loading the bundle behind Node's compile cache parses it once, which
      // takes about a quarter off each start.
      const entry = path.join(directory, "cached.mjs")
      yield* fs.writeFileString(
        entry,
        "import { enableCompileCache } from \"node:module\"\n" +
          "enableCompileCache(" + JSON.stringify(path.join(directory, "cache")) + ")\n" +
          "await import(\"./envoyos.mjs\")\n"
      )

      return { entry }
    })
  ).pipe(Layer.provide(NodeServices.layer))
}
