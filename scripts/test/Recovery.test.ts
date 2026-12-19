import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem, Path } from "effect"
import { TestClock } from "effect/testing"
import process from "node:process"

import type { State } from "../host/Installation.ts"
import { snapshot } from "../host/Recovery.ts"
import type { Runtime } from "../host/Runtime.ts"

const now = 1_800_000_000_000

const state: State = {
  current: { signed: "signed", volume: "os-0123456789abcdef-0123456789abcdef" },
  previous: null
}

// The cold backup runs in the postgres container, which writes the archive into the mounted backup folder.
const database = (fail: boolean) =>
  ({
    compose: Effect.fnUntraced(function*(...args: Array<string>) {
      const fs = yield* FileSystem.FileSystem
      const mount = args.find((arg) => arg.endsWith(":/snapshot"))!.slice(0, -":/snapshot".length)

      yield* fs.writeFileString(mount + "/cluster.tar", "partial archive").pipe(Effect.orDie)
      if (fail) return yield* Effect.fail("docker failed with exit 1")
      yield* fs.writeFileString(mount + "/checksum", "checksum").pipe(Effect.orDie)
    })
  }) as unknown as Runtime

const installation = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const directory = "research/scratchpad"

  yield* fs.makeDirectory(directory, { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "recovery-" })
  const cwd = process.cwd()

  yield* fs.makeDirectory(root + "/backups", { mode: 0o700 })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
  yield* TestClock.setTime(now)
})

it.effect("removes the backup folder when the cold archive fails", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem

    yield* installation

    yield* snapshot(database(true), state).pipe(expectFailure("docker failed with exit 1"))
    assert.deepStrictEqual(yield* fs.readDirectory("backups"), [])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("removes partial backups older than an hour and keeps a recent one", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const stale = "." + String(now - 2 * 3_600_000) + "-0123abcd.partial"
    const recent = "." + String(now - 60_000) + "-0123abcd.partial"

    yield* installation
    yield* fs.makeDirectory(path.join("backups", stale, "nested"), { recursive: true })
    yield* fs.writeFileString(path.join("backups", stale, "cluster.tar"), "killed archive")
    yield* fs.makeDirectory(path.join("backups", recent))

    const id = yield* snapshot(database(false), state)

    assert.deepStrictEqual((yield* fs.readDirectory("backups")).sort(), [recent, id].sort())
    assert.deepStrictEqual((yield* fs.readDirectory(path.join("backups", id))).sort(), [
      "checksum",
      "cluster.tar",
      "state.json"
    ])
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
