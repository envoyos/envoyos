/**
 * Static fixture builds consumed by local development and release staging.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { browserRevision } from "@envoyos/protocol/BrowserTelemetry"
import { Config, Effect, FileSystem, Path } from "effect"
import { build } from "vite"

/**
 * Builds each fixture with Vite and writes the revision that release staging checks.
 *
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildFixtures = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { dirname, join } = yield* Path.Path
  const revision = yield* Config.schema(
    browserRevision,
    "ENVOYOS_REVISION"
  ).pipe(Config.withDefault("development"))

  for (const id of ["alpha", "beta"]) {
    const root = `fixtures/apps/${id}`

    const result = yield* compile(root, revision)
    const mapRoot = join("dist", "telemetry-maps", revision, id)

    yield* fs.remove(join(root, "dist"), { recursive: true, force: true })

    for (const item of result.output) {
      const destination = item.fileName.endsWith(".map")
        ? join(mapRoot, item.fileName.split("/").at(-1)!)
        : join(root, "dist", item.fileName)

      yield* fs.makeDirectory(dirname(destination), { recursive: true })

      const content = item.type === "chunk" ? item.code : item.source

      if (typeof content === "string") yield* fs.writeFileString(destination, content)
      else yield* fs.writeFile(destination, content)
    }

    yield* fs.writeFileString(`${root}/dist/revision.txt`, revision + "\n")
  }
})

const compile = (root: string, revision: string) =>
  Effect.tryPromise(() => build({
    root,
    configFile: false,
    envDir: false,
    resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
    define: { "import.meta.env.ENVOYOS_REVISION": JSON.stringify(revision) },
    build: {
      manifest: true,
      write: false,
      sourcemap: "hidden",
      rolldownOptions: { output: { sourcemapExcludeSources: true } }
    }
  })).pipe(
    Effect.flatMap((result) => "output" in result ? Effect.succeed(result) : Effect.fail("Expected one fixture build"))
  )
