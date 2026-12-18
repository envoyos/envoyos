/**
 * Only durable objects enter a physical backup. Multipart scratch space and uncommitted
 * uploads are discarded. Rehydration always uses an empty installation volume.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { localFileKey } from "@envoyos/storage/provider/LocalFiles"
import { Effect, FileSystem, Option, Stream } from "effect"
import { createHash } from "node:crypto"
import { dirname } from "node:path"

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
      return yield* Effect.fail("Unexpected local object directory.")
    }

    for (const name of (yield* fs.readDirectory(root + directory)).sort()) {
      const path = directory + "/" + name
      if (!localFileKey(path)) return yield* Effect.fail("Invalid local object name.")

      const info = yield* fs.lstat(root + path)
      if (info.type === "Directory") {
        directories.push(path)
        continue
      }
      if (info.type !== "File") return yield* Effect.fail("Unexpected local object type.")
      const type = path.startsWith("products/") ? yield* fs.readFileString(mime("/files", path)) : ""
      // The disk provider publishes by atomic rename. Replacements change the inode.
      const etag = [Option.getOrThrow(info.ino), Option.getOrThrow(info.mtime).getTime(), sha256Hex(type)].join("-")
      items.push({ key: "local/" + path, bytes: Number(info.size), etag })
    }
  }

  return items
})

/** @internal */
export const copyLocal = Effect.fnUntraced(function*(row: { key: string; bytes: number; sha256?: string }) {
  const fs = yield* FileSystem.FileSystem
  const path = row.key.slice("local/".length)
  if (!localFileKey(path)) return yield* Effect.fail("Invalid local file path.")

  let file = "/files/objects"
  for (const segment of path.split("/")) {
    if ((yield* fs.lstat(file)).type !== "Directory") return yield* Effect.fail("Invalid file directory.")
    file += "/" + segment
  }
  const info = yield* fs.lstat(file)
  if (info.type !== "File" || Number(info.size) !== row.bytes) return yield* Effect.fail("Missing local file.")
  const type = path.startsWith("products/")
    ? yield* fs.readFileString(mime("/files", path))
    : "application/octet-stream"
  const pending = (yield* fs.makeTempDirectoryScoped({ directory: "." })) + "/copy"
  yield* fs.copyFile(file, pending)
  const sha256 = yield* checksum(fs.stream(pending))
  if (row.sha256 && row.sha256 !== sha256) return yield* Effect.fail("Local file checksum mismatch.")
  yield* fs.rename(pending, "recovery/" + sha256)

  return { key: row.key, bytes: row.bytes, sha256, type }
}, Effect.scoped)

/** @internal */
export const restoreFiles = Effect.fnUntraced(
  function*(objects: ReadonlyArray<Copy>, root: string, includeBucket: boolean) {
    const fs = yield* FileSystem.FileSystem
    const selected = objects.filter(({ key }) => includeBucket || key.startsWith("local/"))
    if (!selected.length) return
    if ((yield* fs.lstat(root)).type !== "Directory" || (yield* fs.readDirectory(root)).length) {
      return yield* Effect.fail("File recovery requires a fresh volume.")
    }

    const written = new Map<string, Copy>()
    for (const row of selected) {
      const path = row.key.replace(/^(local|primary)\//, "")
      if (path === row.key || !localFileKey(path)) return yield* Effect.fail("Invalid recovery path.")

      const prior = written.get(path)
      if (prior) {
        if (prior.sha256 !== row.sha256 || prior.type !== row.type) {
          return yield* Effect.fail("Conflicting object copies.")
        }
        continue
      }

      const target = root + "/objects/" + path
      yield* fs.makeDirectory(dirname(target), { recursive: true, mode: 0o750 })
      yield* Stream.run(fs.stream("recovery/" + row.sha256), fs.sink(target, { flag: "wx", mode: 0o640 }))
      if ((yield* checksum(fs.stream(target))) !== row.sha256) return yield* Effect.fail("Restored file differs.")
      if (path.startsWith("products/")) {
        yield* fs.writeFileString(mime(root, path), row.type, { flag: "wx", mode: 0o640 })
      }
      written.set(path, row)
    }
  }
)
