/**
 * Copy private maps for an explicit release to the operator's mounted symbol store.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { browserRevision } from "@envoyos/protocol/BrowserTelemetry"
import { Config, Console, Effect, FileSystem, Path } from "effect"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join, resolve } = yield* Path.Path
  const revision = yield* Config.schema(
    browserRevision,
    "ENVOYOS_REVISION"
  )
  const destination = yield* Config.NonEmptyString("ENVOYOS_ERROR_MAPS")
  const root = join("dist", "telemetry-maps", revision)

  if (resolve(destination, revision) === resolve(root)) return yield* Effect.fail("Choose a separate private store")

  for (const app of yield* fs.readDirectory(root)) {
    const source = join(root, app)
    const target = join(destination, revision, app)

    yield* fs.makeDirectory(target, { recursive: true, mode: 0o700 })

    for (const file of yield* fs.readDirectory(source)) {
      if (!/^[\w-]+\.js\.map$/.test(file)) continue

      yield* fs.copyFile(join(source, file), join(target, file))
      yield* fs.chmod(join(target, file), 0o600)
    }

    yield* Console.log("Published private maps for " + app + " at " + revision)
  }
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
