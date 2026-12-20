/**
 * Durable file publication: the bytes and the directory entry reach the disk before a caller reports success.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, type FileSystem, Stream } from "effect"
import { createHash } from "node:crypto"

/**
 * Writes a stream to a new file and flushes it to disk. Publish it under its final name afterwards, then call
 * `syncDirectory` on the target directory. Returns the size and SHA-256 of the bytes written, so a caller can check
 * the content without reading the file again.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const writeSynced = Effect.fnUntraced(
  function*<E>(fs: FileSystem.FileSystem, path: string, source: Stream.Stream<Uint8Array, E>, mode?: number) {
    const handle = yield* fs.open(path, { flag: "w", mode })
    const hash = createHash("sha256")
    let size = 0

    yield* Stream.runForEach(source, (bytes) => {
      size += bytes.byteLength
      hash.update(bytes)

      return handle.writeAll(bytes)
    })
    yield* handle.sync

    return { size, sha256: hash.digest("hex") }
  },
  Effect.scoped
)

/**
 * Flushes a directory so a link or rename inside it survives a crash.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const syncDirectory = Effect.fnUntraced(function*(fs: FileSystem.FileSystem, path: string) {
  const handle = yield* fs.open(path)

  yield* handle.sync
}, Effect.scoped)
