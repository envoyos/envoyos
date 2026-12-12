/**
 * Static fixture builds consumed by local development and release staging.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem } from "effect"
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
  const revision = yield* Config.String("ENVOYOS_REVISION").pipe(Config.withDefault("development"))

  for (const id of ["alpha", "beta"]) {
    const root = `fixtures/apps/${id}`
    yield* Effect.tryPromise(() => build({
      root,
      configFile: false,
      envDir: false,
      resolve: { conditions: ["envoyos-source", "browser", "module", "development|production"] },
      define: { "import.meta.env.ENVOYOS_REVISION": JSON.stringify(revision) },
      build: { manifest: true }
    }))

    yield* fs.writeFileString(`${root}/dist/revision.txt`, revision + "\n")
  }
})
