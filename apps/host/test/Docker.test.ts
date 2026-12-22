/**
 * Tests Docker call deadlines and redacted failure reports.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Logger, References } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import process from "node:process"

import { docker } from "../src/Docker.ts"

// Route `docker` to a script in `directory`, leaving every other command and the real spawner alone.
const fakeDocker = (directory: string) =>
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

const script = Effect.fnUntraced(function*(body: string) {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped()

  yield* fs.writeFileString(directory + "/docker", "#!/bin/sh\n" + body + "\n", { mode: 0o755 })

  return directory
})

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// The deadline leaves the shell time to record its PID when the suite runs under load.
it.live("stops a docker call at its deadline and kills the process", () =>
  Effect.gen(function*() {
    const directory = yield* script("echo $$ > \"$(dirname \"$0\")/pid\"\nexec sleep 30")

    const error = yield* docker(["exec", "psql"], { timeout: "2 seconds" }).pipe(
      Effect.flip,
      Effect.provide(fakeDocker(directory))
    )
    const pid = Number((yield* (yield* FileSystem.FileSystem).readFileString(directory + "/pid")).trim())

    assert.strictEqual(error._tag, "DockerFailed")
    assert.strictEqual(error.reason, "Timeout")
    assert.strictEqual(error.command, "exec psql")
    assert.isFalse(alive(pid))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.live("reports the exit code and logs stderr without credentials", () =>
  Effect.gen(function*() {
    const directory = yield* script("echo 'connect postgresql://user:secret@db failed' >&2\nexit 3")
    const logs: Array<string> = []
    const capture = Logger.make<unknown, void>(({ message }) => {
      logs.push(JSON.stringify(message))
    })

    const error = yield* docker(["exec", "psql", "-c", "SELECT 1"]).pipe(
      Effect.flip,
      Effect.provide([fakeDocker(directory), Logger.layer([capture])]),
      Effect.provideService(References.MinimumLogLevel, "Debug")
    )

    assert.strictEqual(error._tag, "DockerFailed")
    assert.strictEqual(error.reason, "Exit")
    assert.strictEqual(error.exitCode, 3)
    assert.strictEqual(error.command, "exec psql")
    assert.notInclude(error.message, "postgresql")

    const log = logs.join("\n")
    assert.include(log, "postgresql://…@db")
    assert.notInclude(log, "secret")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
