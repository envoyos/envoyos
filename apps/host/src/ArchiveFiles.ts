/**
 * Only durable objects enter a physical backup. Multipart scratch space and uncommitted
 * uploads are discarded. Rehydration always uses an empty installation volume.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { localFileKey } from "@envoyos/storage/provider/LocalFiles"
import { Console, Effect, FileSystem, Option, Path, Schema, Sink, Stream } from "effect"
import { createHash, randomUUID } from "node:crypto"

import { HostStateInvalid, RecoveryRefused } from "./HostError.ts"
import { writeText } from "./StateFile.ts"

const mime = (root: string, path: string) => root + "/mime-" + sha256Hex(path)

// Every filesystem step names the file it touched, so the owner sees which part of the archive cache or file volume
// could not be read or written.
const failsAs = (message: string, file: string) => Effect.mapError(() => new HostStateInvalid({ message, file }))

/**
 * The SHA-256 digest of a byte stream, in hex.
 * @internal
 */
export const checksum = Effect.fnUntraced(function*<E, R>(stream: Stream.Stream<Uint8Array, E, R>) {
  const hash = createHash("sha256")
  yield* Stream.runForEach(stream, (bytes) =>
    Effect.sync(() => {
      hash.update(bytes)
    }))

  return hash.digest("hex")
})

type Copy = { key: string; bytes: number; sha256: string; type: string }

/**
 * A catalogue file names its digest. A product names only its ETag until it is read.
 * @internal
 */
export type Entry = { key: string; bytes: number; sha256?: string; etag?: string }

const archived = Schema.Struct({
  bytes: Schema.Int,
  sha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/)),
  type: Schema.String,
  etag: Schema.optional(Schema.String)
})

/** Archived copies by object key. The staging volume keeps them between backups. */
const indexFile = "recovery/objects.json"

/** Downloads land here first. It shares the cache's filesystem, so the rename never copies. */
const partial = "recovery/.partial"

/**
 * Archived copies by content key.
 * @internal
 */
export type ArchiveIndex = ReadonlyMap<string, typeof archived.Type>

/**
 * Read the archive index of cached copies.
 * @internal
 */
export const readIndex = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const unreadable = failsAs("Cannot read the archive index.", indexFile)
  if (!(yield* fs.exists(indexFile).pipe(unreadable))) return new Map() as ArchiveIndex

  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, archived)))(
    yield* fs.readFileString(indexFile).pipe(unreadable)
  )
  if (Option.isSome(decoded)) return new Map(Object.entries(decoded.value)) as ArchiveIndex

  // A damaged index only costs a full fetch. Every copy is hashed again on the way in.
  yield* Console.error("Ignoring an unreadable archive index. Fetching every object again.")
  return new Map() as ArchiveIndex
})

/**
 * Return the archived copy of an entry when its digest or ETag and its size still match, without reading it.
 * @internal
 */
export const cachedCopy = Effect.fnUntraced(function*(index: ArchiveIndex, row: Entry) {
  const fs = yield* FileSystem.FileSystem
  const entry = index.get(row.key)
  if (!entry || entry.bytes !== row.bytes) return undefined
  if (row.sha256 !== undefined ? entry.sha256 !== row.sha256 : entry.etag !== row.etag) return undefined

  const file = "recovery/" + entry.sha256
  const unreadable = failsAs("Cannot read an archived copy.", file)
  if (
    !(yield* fs.exists(file).pipe(unreadable)) || Number((yield* fs.stat(file).pipe(unreadable)).size) !== row.bytes
  ) {
    return undefined
  }

  return { key: row.key, bytes: row.bytes, sha256: entry.sha256, type: entry.type }
})

/**
 * Hash a stream while writing it beside the cache, then rename it to its digest. A mismatch with the declared
 * digest fails before the copy becomes visible.
 * @internal
 */
export const keep = Effect.fnUntraced(function*<E, R>(body: Stream.Stream<Uint8Array, E, R>, expected?: string) {
  const fs = yield* FileSystem.FileSystem
  const hash = createHash("sha256")
  const pending = partial + "/" + randomUUID()

  const unwritable = failsAs("Cannot write a copy into the archive cache.", pending)

  yield* fs.makeDirectory(partial, { recursive: true }).pipe(unwritable)
  yield* body.pipe(
    Stream.tap((bytes) =>
      Effect.sync(() => {
        hash.update(bytes)
      })
    ),
    Stream.run(
      fs.sink(pending, { flag: "wx" }).pipe(
        Sink.mapError(() =>
          new HostStateInvalid({ message: "Cannot write a copy into the archive cache.", file: pending })
        )
      )
    )
  )

  const sha256 = hash.digest("hex")
  if (expected !== undefined && expected !== sha256) {
    return yield* new HostStateInvalid({ message: "A stored file does not match its recorded checksum." })
  }
  yield* fs.rename(pending, "recovery/" + sha256).pipe(unwritable)

  return sha256
})

/**
 * Keep only the listed copies, record them for the next run and return how many unlisted copies were removed.
 * @internal
 */
export const pruneCache = Effect.fnUntraced(function*(objects: ReadonlyArray<Copy & { etag?: string | undefined }>) {
  const fs = yield* FileSystem.FileSystem
  const listed = new Set(objects.map((row) => row.sha256))
  let removed = 0

  for (const name of yield* fs.readDirectory("recovery").pipe(failsAs("Cannot list the archive cache.", "recovery"))) {
    if (!/^[0-9a-f]{64}$/.test(name) || listed.has(name)) continue
    yield* fs.remove("recovery/" + name).pipe(
      failsAs("Cannot remove an unlisted copy from the archive cache.", "recovery/" + name)
    )
    removed++
  }

  const index = Object.fromEntries(objects.map(({ key, bytes, sha256, type, etag }) => [
    key,
    { bytes, sha256, type, ...etag === undefined ? {} : { etag } }
  ]))
  yield* writeText(indexFile, JSON.stringify(index), 0o644).pipe(failsAs("Cannot record the archive index.", indexFile))
  // A download that failed part way leaves its pending copy behind.
  yield* fs.remove(partial, { recursive: true, force: true }).pipe(
    failsAs("Cannot clear unfinished copies from the archive cache.", partial)
  )

  return removed
})

/**
 * List the product files on the local file volume.
 * @internal
 */
export const localProducts = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const items: Array<{ key: string; bytes: number; etag: string }> = []
  if (!(yield* fs.exists("/files").pipe(failsAs("Cannot read the local file volume.", "/files")))) return items
  const root = "/files/objects/"
  const directories = ["products", "workflows"]

  while (directories.length) {
    const directory = directories.pop()!
    const unreadable = failsAs("Cannot read a local object directory.", root + directory)
    if (!(yield* fs.exists(root + directory).pipe(unreadable))) continue
    if ((yield* fs.lstat(root + directory).pipe(unreadable)).type !== "Directory") {
      return yield* new HostStateInvalid({
        message: "Unexpected local object directory.",
        file: root + directory
      })
    }

    for (const name of (yield* fs.readDirectory(root + directory).pipe(unreadable)).sort()) {
      const path = directory + "/" + name
      if (!localFileKey(path)) {
        return yield* new HostStateInvalid({ message: "Invalid local object name.", file: root + path })
      }

      const info = yield* fs.lstat(root + path).pipe(failsAs("Cannot read a local object.", root + path))
      if (info.type === "Directory") {
        directories.push(path)
        continue
      }
      if (info.type !== "File") {
        return yield* new HostStateInvalid({ message: "Unexpected local object type.", file: root + path })
      }
      const type = path.startsWith("products/")
        ? yield* fs.readFileString(mime("/files", path)).pipe(
          failsAs("Cannot read a local object's content type.", mime("/files", path))
        )
        : ""
      // The disk provider publishes by atomic rename. Replacements change the inode.
      if (Option.isNone(info.ino) || Option.isNone(info.mtime)) {
        return yield* new HostStateInvalid({ message: "A local file has no inode or modification time.", file: path })
      }
      const etag = [info.ino.value, info.mtime.value.getTime(), sha256Hex(type)].join("-")
      items.push({ key: "local/" + path, bytes: Number(info.size), etag })
    }
  }

  return items
})

/**
 * Copy one local file into the archive and return its digest.
 * @internal
 */
export const copyLocal = Effect.fnUntraced(function*(row: Entry) {
  const fs = yield* FileSystem.FileSystem
  const path = row.key.slice("local/".length)
  if (!localFileKey(path)) return yield* new HostStateInvalid({ message: "Invalid local file path.", file: row.key })

  let file = "/files/objects"
  for (const segment of path.split("/")) {
    if ((yield* fs.lstat(file).pipe(failsAs("Cannot read a local file directory.", file))).type !== "Directory") {
      return yield* new HostStateInvalid({ message: "Invalid file directory.", file })
    }
    file += "/" + segment
  }
  const unreadable = failsAs("Cannot read a local file.", file)
  const info = yield* fs.lstat(file).pipe(unreadable)
  if (info.type !== "File" || Number(info.size) !== row.bytes) {
    return yield* new HostStateInvalid({ message: "Missing local file.", file })
  }
  const type = path.startsWith("products/")
    ? yield* fs.readFileString(mime("/files", path)).pipe(
      failsAs("Cannot read a local file's content type.", mime("/files", path))
    )
    : "application/octet-stream"
  const sha256 = yield* keep(
    fs.stream(file).pipe(Stream.mapError(() => new HostStateInvalid({ message: "Cannot read a local file.", file }))),
    row.sha256
  )

  return { key: row.key, bytes: row.bytes, sha256, type }
})

/**
 * Write archived objects back under a restore root.
 * @internal
 */
export const restoreFiles = Effect.fnUntraced(
  function*(objects: ReadonlyArray<Copy>, root: string, includeBucket: boolean) {
    const fs = yield* FileSystem.FileSystem
    const { dirname } = yield* Path.Path
    const selected = objects.filter(({ key }) => includeBucket || key.startsWith("local/"))
    if (!selected.length) return
    const unreadable = failsAs("Cannot read the recovery file volume.", root)
    if (
      (yield* fs.lstat(root).pipe(unreadable)).type !== "Directory" ||
      (yield* fs.readDirectory(root).pipe(unreadable)).length
    ) {
      return yield* new RecoveryRefused({ message: "File recovery requires a fresh volume.", reason: "Occupied" })
    }

    const written = new Map<string, Copy>()
    for (const row of selected) {
      const path = row.key.replace(/^(local|primary)\//, "")
      if (path === row.key || !localFileKey(path)) {
        return yield* new HostStateInvalid({ message: "Invalid recovery path.", file: row.key })
      }

      const prior = written.get(path)
      if (prior) {
        if (prior.sha256 !== row.sha256 || prior.type !== row.type) {
          return yield* new HostStateInvalid({ message: "Conflicting object copies.", file: row.key })
        }
        continue
      }

      const target = root + "/objects/" + path
      const unwritable = failsAs("Cannot restore a file into the recovery volume.", target)
      yield* fs.makeDirectory(dirname(target), { recursive: true, mode: 0o750 }).pipe(unwritable)
      yield* Stream.run(fs.stream("recovery/" + row.sha256), fs.sink(target, { flag: "wx", mode: 0o640 })).pipe(
        unwritable
      )
      if ((yield* checksum(fs.stream(target)).pipe(unwritable)) !== row.sha256) {
        return yield* new RecoveryRefused({ message: "Restored file differs.", reason: "Mismatch" })
      }
      if (path.startsWith("products/")) {
        yield* fs.writeFileString(mime(root, path), row.type, { flag: "wx", mode: 0o640 }).pipe(
          failsAs("Cannot restore a file's content type.", mime(root, path))
        )
      }
      written.set(path, row)
    }
  }
)
