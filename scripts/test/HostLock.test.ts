import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"
import { randomUUID } from "node:crypto"
import process from "node:process"

import { exclusive, processStart } from "../host/HostLock.ts"

// A marker naming this test process stands in for a lock whose PID is alive.
const lockedBy = Effect.fnUntraced(function*(start: string) {
  const fs = yield* FileSystem.FileSystem
  const directory = "research/scratchpad"
  const cwd = process.cwd()

  yield* fs.makeDirectory(directory, { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "lock-" })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))

  const boot = process.platform === "linux"
    ? (yield* fs.readFileString("/proc/sys/kernel/random/boot_id")).trim()
    : "host"

  yield* fs.makeDirectory(".operation")
  yield* fs.writeFileString(".operation/" + process.pid + "." + boot + "." + start + "." + randomUUID(), "")
})

it.effect("reclaims a lock whose PID now belongs to a process that started later", () =>
  Effect.gen(function*() {
    yield* lockedBy("1")

    assert.strictEqual(yield* exclusive(Effect.succeed("ran")), "ran")
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("honors a lock held by a live process with the recorded start time", () =>
  Effect.gen(function*() {
    const start = yield* processStart(process.pid)

    assert.isDefined(start)
    yield* lockedBy(start!)

    yield* exclusive(Effect.succeed("ran")).pipe(
      expectFailure("Host is busy or the installation directory is not writable.")
    )
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
