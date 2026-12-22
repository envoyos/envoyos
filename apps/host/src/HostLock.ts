/**
 * One host command at a time. The lock names its owner by process, boot and start time, so a dead owner's lock can
 * be reclaimed even after the kernel reuses its PID.
 * @stability unstable
 * @since 0.0.1
 */
import { Console, Effect, FileSystem } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"
import { randomUUID } from "node:crypto"

import { HostBusy, HostStateInvalid } from "./HostError.ts"

const lock = ".operation"
const marker = /^(\d+)\.([a-z0-9-]+)\.(\d+)\.[a-f0-9-]+$/

/**
 * When the process started, as a number that is stable for the process's lifetime. Undefined when no process has
 * this PID. Linux reports clock ticks since boot and other platforms milliseconds since the epoch.
 * @internal
 */
export const processStart = Effect.fnUntraced(function*(pid: number) {
  const fs = yield* FileSystem.FileSystem
  const unverified = (file?: string) => new HostStateInvalid({ message: "Cannot verify the host lock owner.", file })

  if (process.platform === "linux") {
    const file = "/proc/" + pid + "/stat"
    if (!(yield* fs.exists(file).pipe(Effect.mapError(() => unverified(file))))) return

    // The command name may contain spaces and parentheses, so count fields from its closing parenthesis.
    const stat = yield* fs.readFileString(file).pipe(Effect.mapError(() => unverified(file)))
    const start = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]
    if (!start || !/^\d+$/.test(start)) return yield* unverified(file)

    return start
  }

  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const started = (yield* spawner.string(ChildProcess.make("ps", ["-o", "lstart=", "-p", String(pid)])).pipe(
    Effect.mapError(() => unverified())
  )).trim()
  if (!started) return

  const time = Date.parse(started)
  if (!Number.isSafeInteger(time)) return yield* unverified()

  return String(time)
})

/**
 * Run the job while holding the host lock in the current installation directory.
 * @internal
 */
export const exclusive = <A, E, R>(job: Effect.Effect<A, E, R>) => Effect.scoped(Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const bootFile = "/proc/sys/kernel/random/boot_id"
  const boot = process.platform === "linux"
    ? (yield* fs.readFileString(bootFile).pipe(
      Effect.mapError(() =>
        new HostStateInvalid({ message: "Cannot read the boot ID for the host lock.", file: bootFile })
      )
    )).trim()
    : "host"
  const start = yield* processStart(process.pid)
  if (!start) return yield* new HostStateInvalid({ message: "Cannot verify the host lock owner." })
  const unwritable = () => new HostStateInvalid({ message: "The installation directory is not writable.", file: lock })
  const staging = yield* fs.makeTempDirectoryScoped({ directory: ".", prefix: ".lock-" }).pipe(
    Effect.mapError(unwritable)
  )

  // Rename publishes a populated directory atomically. Contenders can only remove a dead owner's unique marker.
  yield* fs.writeFileString(staging + "/" + process.pid + "." + boot + "." + start + "." + randomUUID(), "").pipe(
    Effect.mapError(unwritable)
  )
  const unreadable = () => new HostStateInvalid({ message: "Cannot read the host lock.", file: lock })
  if (yield* fs.exists(lock).pipe(Effect.mapError(unreadable))) {
    const owners = yield* fs.readDirectory(lock).pipe(Effect.mapError(unreadable))
    const owner = owners[0]
    const match = owner?.match(marker)

    // The owner is live only while a process with its PID and start time runs on the same boot.
    if (owners.length === 1 && owner && match) {
      const alive = match[2] === boot && (yield* processStart(Number(match[1]))) === match[3]

      if (!alive) yield* fs.remove(lock + "/" + owner).pipe(Effect.mapError(unwritable))
    }
  }

  yield* Effect.acquireRelease(
    fs.rename(staging, lock).pipe(
      Effect.catch(() =>
        Effect.gen(function*() {
          if (!(yield* fs.exists(lock).pipe(Effect.orElseSucceed(() => false)))) return yield* unwritable()

          // Name the holder so the owner can tell a running command from one that crashed.
          const owner = (yield* fs.readDirectory(lock).pipe(Effect.orElseSucceed(() => [])))[0]?.match(marker)?.[1]
          return yield* new HostBusy({
            message: owner
              ? "Another envoyos command (process " + owner + ") is running on this host. Wait for it to finish."
              : "Another envoyos command is running on this host. Wait for it to finish.",
            operation: owner
          })
        })
      )
    ),
    () => fs.rename(lock, staging).pipe(Effect.orDie)
  )

  return yield* job
}))

/**
 * Remove the host lock without checking its owner, after printing what it held. For locks the owner check cannot
 * decide, such as one with unexpected entries. The caller confirms no other host command is running.
 * @internal
 */
export const unlock = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(lock))) return yield* Console.log("No host lock.")

  const entries = yield* fs.readDirectory(lock)
  yield* Console.log("Removing the host lock. It held:", entries.length ? entries.join(", ") : "nothing")
  yield* fs.remove(lock, { recursive: true })
}).pipe(
  Effect.catchTag(
    "PlatformError",
    () => Effect.fail(new HostStateInvalid({ message: "Cannot remove the host lock.", file: lock }))
  )
)
