/**
 * A fake `docker` binary for host tests: a shell script in a temporary directory that the spawner runs instead.
 */
import { NodeServices } from "@effect/platform-node"
import { Effect, FileSystem, Layer } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/** Route `docker` to the script in `directory`, leaving every other command and the real spawner alone. */
export const fakeDocker = (directory: string) =>
  Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function*() {
      const real = yield* ChildProcessSpawner.ChildProcessSpawner

      return ChildProcessSpawner.make((command) =>
        real.spawn(
          command._tag === "StandardCommand" && command.command === "docker"
            ? ChildProcess.make(directory + "/docker", command.args, command.options)
            : command
        )
      )
    })
  ).pipe(Layer.provide(NodeServices.layer))

/** Write `body` as the fake `docker` script in a scoped temporary directory and return the directory. */
export const dockerScript = Effect.fnUntraced(function*(body: string) {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped()

  yield* fs.writeFileString(directory + "/docker", "#!/bin/sh\n" + body + "\n", { mode: 0o755 })

  return directory
})
