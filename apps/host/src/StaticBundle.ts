/**
 * Enforce the same public file boundary at signing and installation.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem, Option } from "effect"

import { HostStateInvalid } from "./HostError.ts"

const asset = /^[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]{8,}\.(?:js|css|svg|png|webp|avif|jpe?g|ico|woff2?)$/
const invalid = "Expected index.html and hashed files in assets/ only, up to 128 files and 16 MiB."

// Validate the isolated copy before forwarding any bytes to the edge. Never unpack the publisher's tar there.
/**
 * List a static bundle's regular files, refusing links.
 * @internal
 */
export const staticFiles = Effect.fnUntraced(function*(dir: string) {
  const fs = yield* FileSystem.FileSystem
  // lstat, so a symlinked directory or file is refused rather than followed.
  const stat = (path: string) =>
    fs.lstat(path).pipe(Effect.mapError(() => new HostStateInvalid({ message: invalid, file: dir })))
  const inspect = (path: string) => stat(dir + "/" + path)
  const list = (path: string) =>
    fs.readDirectory(path).pipe(Effect.mapError(() => new HostStateInvalid({ message: invalid, file: dir })))

  if ((yield* stat(dir)).type !== "Directory") return yield* new HostStateInvalid({ message: invalid, file: dir })

  const entries = yield* list(dir)
  if (!entries.includes("index.html") || entries.some((path) => path !== "index.html" && path !== "assets")) {
    return yield* new HostStateInvalid({ message: invalid, file: dir })
  }
  const paths = ["index.html"]
  if (entries.includes("assets")) {
    if ((yield* inspect("assets")).type !== "Directory") {
      return yield* new HostStateInvalid({ message: invalid, file: dir })
    }
    for (const file of yield* list(dir + "/assets")) {
      if (!asset.test(file)) return yield* new HostStateInvalid({ message: invalid, file: dir })
      paths.push("assets/" + file)
    }
  }
  if (paths.length > 128) return yield* new HostStateInvalid({ message: invalid, file: dir })

  let total = 0
  const files = []
  for (const path of paths) {
    const entry = yield* inspect(path)
    const size = Number(entry.size)
    total += size
    if (
      entry.type !== "File" || Option.getOrUndefined(entry.nlink) !== BigInt(1) || total > 16777216 ||
      (path === "index.html" && !size)
    ) {
      return yield* new HostStateInvalid({ message: invalid, file: dir })
    }
    const bytes = yield* fs.readFile(dir + "/" + path).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: invalid, file: dir }))
    )
    if (
      /\b(?:DATABASE_URL|ENVOYOS_CREDENTIAL|POSTGRES_PASSWORD)\b|postgres(?:ql)?:\/\/|BEGIN [A-Z ]*PRIVATE KEY/.test(
        Buffer.from(bytes).toString("latin1")
      )
    ) {
      return yield* new HostStateInvalid({ message: "Remove server credentials from the public bundle.", file: path })
    }
    files.push({ path, bytes })
  }
  return files
})
