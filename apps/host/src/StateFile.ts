/**
 * Replace host state files atomically, so a crash leaves the old or the new contents and never a short file.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Path } from "effect"
import { randomUUID } from "node:crypto"

import { HostStateInvalid } from "./HostError.ts"

/**
 * Replace a file so that a crash leaves either the old or the new contents, never a short file. The contents and
 * mode reach the disk before the rename, and the directory entry after it.
 * @internal
 */
export const writeText = Effect.fnUntraced(function*(file: string, value: string, mode = 0o600) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.dirname(file)
  // The temporary file shares the destination's directory, so the rename never crosses a mount.
  const temporary = path.join(directory, ".pending-" + randomUUID())

  yield* Effect.gen(function*() {
    yield* Effect.gen(function*() {
      yield* Effect.scoped(Effect.gen(function*() {
        const handle = yield* fs.open(temporary, { flag: "wx", mode })

        yield* handle.writeAll(new TextEncoder().encode(value))
        // The open mode is subject to the umask.
        yield* fs.chmod(temporary, mode)
        yield* handle.sync
      }))
      yield* fs.rename(temporary, file)
    }).pipe(Effect.onError(() => fs.remove(temporary, { force: true }).pipe(Effect.orDie)))

    yield* Effect.scoped(Effect.flatMap(fs.open(directory), (handle) => handle.sync))
  }).pipe(Effect.mapError(() => new HostStateInvalid({ message: "Cannot write " + file + ".", file })))
})

/**
 * Write a JSON state file atomically.
 * @internal
 */
export const write = (file: string, value: unknown, mode = 0o600) =>
  writeText(file, JSON.stringify(value, null, 2) + "\n", mode)
