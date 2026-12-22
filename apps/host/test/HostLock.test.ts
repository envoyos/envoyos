/**
 * Tests that the host lock reclaims a stale holder and honors a live one.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, FileSystem } from "effect"
import { randomUUID } from "node:crypto"
import process from "node:process"

import { exclusive, processStart } from "../src/HostLock.ts"

// Run the rest of the test inside a fresh installation directory.
const installationDirectory = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const directory = "research/scratchpad"
  const cwd = process.cwd()

  yield* fs.makeDirectory(directory, { recursive: true })
  const root = yield* fs.makeTempDirectoryScoped({ directory, prefix: "lock-" })
  yield* Effect.acquireRelease(Effect.sync(() => process.chdir(root)), () => Effect.sync(() => process.chdir(cwd)))
})

// A marker naming this test process stands in for a lock whose PID is alive.
const lockedBy = Effect.fnUntraced(function*(start: string) {
  const fs = yield* FileSystem.FileSystem
  yield* installationDirectory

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

    const busy = yield* exclusive(Effect.succeed("ran")).pipe(expectFailure({ _tag: "HostBusy" }))
    assert.strictEqual(busy.operation, String(process.pid))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect.skipIf(process.getuid?.() === 0)(
  "reports a read-only installation directory as unwritable, not busy",
  () =>
    Effect.gen(function*() {
      const fs = yield* FileSystem.FileSystem
      yield* installationDirectory
      // Restore write access before the scope removes the directory.
      yield* Effect.acquireRelease(fs.chmod(".", 0o500), () => fs.chmod(".", 0o700).pipe(Effect.orDie))

      yield* exclusive(Effect.succeed("ran")).pipe(expectFailure({ _tag: "HostStateInvalid", file: ".operation" }))
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
)
