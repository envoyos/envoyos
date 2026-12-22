/**
 * Only durable objects enter a physical backup. Multipart scratch space and uncommitted
 * uploads are discarded. Rehydration always uses an empty installation volume.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { localFileKey } from "@envoyos/storage/provider/LocalFiles"
import { Console, Effect, FileSystem, Option, Schema, Stream } from "effect"
import { createHash, randomUUID } from "node:crypto"
import { dirname } from "node:path"

import { HostStateInvalid, RecoveryRefused } from "./HostError.ts"

const mime = (root: string, path: string) => root + "/mime-" + sha256Hex(path)

/** @internal */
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

/** @internal */
export type ArchiveIndex = ReadonlyMap<string, typeof archived.Type>

/** @internal */
export const readIndex = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* fs.exists(indexFile))) return new Map() as ArchiveIndex

  const decoded = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Record(Schema.String, archived)))(
    yield* fs.readFileString(indexFile)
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
  if (!(yield* fs.exists(file)) || Number((yield* fs.stat(file)).size) !== row.bytes) return undefined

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

  yield* fs.makeDirectory(partial, { recursive: true })
  yield* body.pipe(
    Stream.tap((bytes) =>
      Effect.sync(() => {
        hash.update(bytes)
      })
    ),
    Stream.run(fs.sink(pending, { flag: "wx" }))
  )

  const sha256 = hash.digest("hex")
  if (expected !== undefined && expected !== sha256) {
    return yield* new HostStateInvalid({ message: "A stored file does not match its recorded checksum." })
  }
  yield* fs.rename(pending, "recovery/" + sha256)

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

  for (const name of yield* fs.readDirectory("recovery")) {
    if (!/^[0-9a-f]{64}$/.test(name) || listed.has(name)) continue
    yield* fs.remove("recovery/" + name)
    removed++
  }

  const index = Object.fromEntries(objects.map(({ key, bytes, sha256, type, etag }) => [
    key,
    { bytes, sha256, type, ...etag === undefined ? {} : { etag } }
  ]))
  yield* fs.makeDirectory(partial, { recursive: true })
  yield* fs.writeFileString(partial + "/objects.json", JSON.stringify(index))
  yield* fs.rename(partial + "/objects.json", indexFile)
  yield* fs.remove(partial, { recursive: true })

  return removed
})

/** @internal */
export const localProducts = Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const items: Array<{ key: string; bytes: number; etag: string }> = []
  if (!(yield* fs.exists("/files"))) return items
  const root = "/files/objects/"
  const directories = ["products", "workflows"]

  while (directories.length) {
    const directory = directories.pop()!
    if (!(yield* fs.exists(root + directory))) continue
    if ((yield* fs.lstat(root + directory)).type !== "Directory") {
      return yield* new HostStateInvalid({
        message: "Unexpected local object directory.",
        file: root + directory
      })
    }

    for (const name of (yield* fs.readDirectory(root + directory)).sort()) {
      const path = directory + "/" + name
      if (!localFileKey(path)) {
        return yield* new HostStateInvalid({ message: "Invalid local object name.", file: root + path })
      }

      const info = yield* fs.lstat(root + path)
      if (info.type === "Directory") {
        directories.push(path)
        continue
      }
      if (info.type !== "File") {
        return yield* new HostStateInvalid({ message: "Unexpected local object type.", file: root + path })
      }
      const type = path.startsWith("products/") ? yield* fs.readFileString(mime("/files", path)) : ""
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

/** @internal */
export const copyLocal = Effect.fnUntraced(function*(row: Entry) {
  const fs = yield* FileSystem.FileSystem
  const path = row.key.slice("local/".length)
  if (!localFileKey(path)) return yield* new HostStateInvalid({ message: "Invalid local file path.", file: row.key })

  let file = "/files/objects"
  for (const segment of path.split("/")) {
    if ((yield* fs.lstat(file)).type !== "Directory") {
      return yield* new HostStateInvalid({ message: "Invalid file directory.", file })
    }
    file += "/" + segment
  }
  const info = yield* fs.lstat(file)
  if (info.type !== "File" || Number(info.size) !== row.bytes) {
    return yield* new HostStateInvalid({ message: "Missing local file.", file })
  }
  const type = path.startsWith("products/")
    ? yield* fs.readFileString(mime("/files", path))
    : "application/octet-stream"
  const sha256 = yield* keep(fs.stream(file), row.sha256)

  return { key: row.key, bytes: row.bytes, sha256, type }
})

/** @internal */
export const restoreFiles = Effect.fnUntraced(
  function*(objects: ReadonlyArray<Copy>, root: string, includeBucket: boolean) {
    const fs = yield* FileSystem.FileSystem
    const selected = objects.filter(({ key }) => includeBucket || key.startsWith("local/"))
    if (!selected.length) return
    if ((yield* fs.lstat(root)).type !== "Directory" || (yield* fs.readDirectory(root)).length) {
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
      yield* fs.makeDirectory(dirname(target), { recursive: true, mode: 0o750 })
      yield* Stream.run(fs.stream("recovery/" + row.sha256), fs.sink(target, { flag: "wx", mode: 0o640 }))
      if ((yield* checksum(fs.stream(target))) !== row.sha256) {
        return yield* new RecoveryRefused({ message: "Restored file differs.", reason: "Mismatch" })
      }
      if (path.startsWith("products/")) {
        yield* fs.writeFileString(mime(root, path), row.type, { flag: "wx", mode: 0o640 })
      }
      written.set(path, row)
    }
  }
)
