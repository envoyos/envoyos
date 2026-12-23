/**
 * Fixture builds: the static routing sites consumed by local development and release staging, and the linked
 * reference apps `pnpm dev --app` installs. Those bundle from workspace sources, because their images copy `dist/`
 * instead of installing the published SDK, which lags the platform they test.
 * @stability unstable
 * @since 0.0.1
 */
import { BrowserRevision } from "@envoyos/protocol/BrowserTelemetry"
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
  const { basename, dirname, join } = yield* Path.Path
  const revision = yield* Config.schema(
    BrowserRevision,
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
        ? join(mapRoot, basename(item.fileName))
        : join(root, "dist", item.fileName)

      yield* fs.makeDirectory(dirname(destination), { recursive: true })

      const content = item.type === "chunk" ? item.code : item.source

      if (typeof content === "string") yield* fs.writeFileString(destination, content)
      else yield* fs.writeFile(destination, content)
    }

    yield* fs.writeFileString(`${root}/dist/revision.txt`, revision + "\n")
  }

  yield* buildLinked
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

/**
 * The linked reference app directories, provider first.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const linkedApps: ReadonlyArray<string> = ["fixtures/linked/alpha", "fixtures/linked/beta"]

const bundle = (root: string) =>
  Effect.tryPromise({
    try: () =>
      build({
        root,
        configFile: false,
        envDir: false,
        publicDir: false,
        logLevel: "warn",
        ssr: {
          noExternal: true,
          target: "node",
          // An SSR build ignores the top-level resolve options, and a fresh checkout has no dist/ to fall back on.
          resolve: { conditions: ["workspace-source", "node", "import", "module", "default"] }
        },
        build: {
          ssr: true,
          target: "node26",
          outDir: "dist",
          emptyOutDir: true,
          minify: false,
          sourcemap: false,
          rolldownOptions: {
            input: { app: "app.ts", "server/Main": "server/Main.ts", "server/Migrate": "server/Migrate.ts" },
            output: { format: "es", entryFileNames: "[name].js", chunkFileNames: "chunks/[name]-[hash].js" }
          }
        }
      }),
    catch: () => new FixtureBuildFailed({ message: "Could not bundle " + root + ". Check its server sources." })
  })

/**
 * Bundles each linked app's declaration, server and migrations into its `dist/`.
 *
 * @stability unstable
 * @category building
 * @since 0.0.1
 */
export const buildLinked = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem

  for (const root of linkedApps) {
    yield* bundle(root)

    for (const file of ["app.js", "server/Main.js", "server/Migrate.js"]) {
      if (!(yield* fs.exists(root + "/dist/" + file))) {
        return yield* new FixtureBuildFailed({
          message: "The " + root + " bundle has no " + file + ". Check its build."
        })
      }
    }
  }
})
