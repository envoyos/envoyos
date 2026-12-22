/**
 * Static fixture builds consumed by local development and release staging.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { browserRevision } from "@envoyos/protocol/BrowserTelemetry"
import { Config, Effect, FileSystem, Path, Schema } from "effect"
import { build } from "vite"

/**
 * Vite returned something other than one build for a fixture app.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class FixtureBuildFailed
  extends Schema.TaggedError<FixtureBuildFailed>("@envoyos/scripts/fixtures/FixtureBuildFailed")("FixtureBuildFailed", {
    message: Schema.String
  })
{}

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
    "REVISION"
  ).pipe(Config.withDefault("development"))

  for (const id of ["alpha", "beta"]) {
    const root = `fixtures/apps/${id}`

    const result = yield* compile(root, revision)
    const mapRoot = join("dist", "telemetry-maps", revision, id)

    // The running development edge bind-mounts this directory. Replacing it leaves Caddy on the old inode.
    const output = join(root, "dist")
    yield* fs.makeDirectory(output, { recursive: true })
    for (const name of yield* fs.readDirectory(output)) {
      yield* fs.remove(join(output, name), { recursive: true, force: true })
    }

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
    resolve: { conditions: ["workspace-source", "browser", "module", "development|production"] },
    define: { "import.meta.env.REVISION": JSON.stringify(revision) },
    build: {
      manifest: true,
      write: false,
      sourcemap: "hidden",
      rolldownOptions: { output: { sourcemapExcludeSources: true } }
    }
  })).pipe(
    Effect.flatMap((result) =>
      "output" in result
        ? Effect.succeed(result)
        : Effect.fail(
          new FixtureBuildFailed({ message: "The " + root + " build must produce one output. Check its options." })
        )
    )
  )
