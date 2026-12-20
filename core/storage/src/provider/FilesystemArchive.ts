/**
 * Private, write-once object archive on an operator-owned POSIX mount.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Config, Effect, FileSystem, Stream } from "effect"
import { isAbsolute, join } from "node:path"

import { syncDirectory, writeSynced } from "./DurableFiles.ts"
import { fileError as failure, invalid, ProviderError } from "./Errors.ts"

/**
 * Open an existing directory. Flat digest names keep object keys out of filesystem paths.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const filesystemArchive = Effect.gen(function*() {
  const root = yield* Config.NonEmptyString("BACKUP_DIRECTORY")
  const fs = yield* FileSystem.FileSystem

  if (!isAbsolute(root) || (yield* fs.stat(root).pipe(Effect.mapError(failure))).type !== "Directory") {
    return yield* invalid
  }

  const path = (key: string) => join(root, sha256Hex(key))

  const publish = Effect.fnUntraced(function*(key: string, source: Stream.Stream<Uint8Array, ProviderError>) {
    const temporary = yield* fs.makeTempFileScoped({ directory: root }).pipe(Effect.mapError(failure))

    const written = yield* writeSynced(fs, temporary, source).pipe(
      Effect.mapError((error) => error instanceof ProviderError ? error : failure(error))
    )

    // The link is exclusive, so a second publication of the same key fails `Exists`.
    yield* fs.link(temporary, path(key)).pipe(Effect.mapError(failure))
    yield* syncDirectory(fs, root).pipe(Effect.mapError(failure))

    return written
  }, Effect.scoped)

  return {
    publish,
    head: (key: string) =>
      fs.stat(path(key)).pipe(Effect.map((info) => ({ size: Number(info.size) })), Effect.mapError(failure)),
    // Only the sampled check removes a key, to replace bytes that no longer match the recorded digest.
    remove: (key: string) => fs.remove(path(key), { force: true }).pipe(Effect.mapError(failure)),
    read: (key: string, range?: { readonly start: number; readonly end: number }) =>
      fs.stream(path(key), range ? { offset: range.start, bytesToRead: range.end - range.start + 1 } : {}).pipe(
        Stream.mapError(failure)
      )
  }
})
