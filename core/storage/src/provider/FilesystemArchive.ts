/**
 * Private, write-once object archive on an operator-owned POSIX mount.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Effect, FileSystem, type PlatformError, Stream } from "effect"
import { createHash } from "node:crypto"
import { isAbsolute, join } from "node:path"

import { invalid, ProviderError } from "./Errors.ts"

const failure = (error: PlatformError.PlatformError) =>
  new ProviderError({ reason: error.reason._tag === "NotFound" ? "Missing" : "Unavailable" })

/**
 * Open an existing directory. Flat digest names keep object keys out of filesystem paths.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const filesystemArchive = Effect.gen(function*() {
  const root = yield* Config.NonEmptyString("ENVOYOS_BACKUP_DIRECTORY")
  const fs = yield* FileSystem.FileSystem

  if (!isAbsolute(root) || (yield* fs.stat(root).pipe(Effect.mapError(failure))).type !== "Directory") {
    return yield* invalid
  }

  const path = (key: string) => join(root, createHash("sha256").update(key).digest("hex"))

  const publish = Effect.fnUntraced(function*(key: string, source: Stream.Stream<Uint8Array, ProviderError>) {
    const temporary = yield* fs.makeTempFileScoped({ directory: root }).pipe(Effect.mapError(failure))

    yield* Stream.run(source, fs.sink(temporary)).pipe(
      Effect.mapError((error) => error instanceof ProviderError ? error : failure(error))
    )

    yield* fs.link(temporary, path(key)).pipe(Effect.mapError(failure))
  }, Effect.scoped)

  return {
    publish,
    head: (key: string) =>
      fs.stat(path(key)).pipe(Effect.map((info) => ({ size: Number(info.size) })), Effect.mapError(failure)),
    read: (key: string, range?: { readonly start: number; readonly end: number }) =>
      fs.stream(path(key), range ? { offset: range.start, bytesToRead: range.end - range.start + 1 } : {}).pipe(
        Stream.mapError(failure)
      )
  }
})
