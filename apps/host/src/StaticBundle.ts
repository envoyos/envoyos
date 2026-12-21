/**
 * Enforce the same public file boundary at signing and installation.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, FileSystem } from "effect"
import { lstatSync } from "node:fs"

const asset = /^[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]{8,}\.(?:js|css|svg|png|webp|avif|jpe?g|ico|woff2?)$/
const invalid = "Expected index.html and hashed files in assets/ only, up to 128 files and 16 MiB."

// Validate the isolated copy before forwarding any bytes to the edge. Never unpack the publisher's tar there.
/** @internal */
export const staticFiles = Effect.fnUntraced(function*(dir: string) {
  const fs = yield* FileSystem.FileSystem
  if (!(yield* Effect.try({ try: () => lstatSync(dir), catch: () => invalid })).isDirectory()) {
    return yield* Effect.fail(invalid)
  }
  const entries = yield* fs.readDirectory(dir)
  if (!entries.includes("index.html") || entries.some((path) => path !== "index.html" && path !== "assets")) {
    return yield* Effect.fail(invalid)
  }
  const inspect = (path: string) => Effect.try({ try: () => lstatSync(dir + "/" + path), catch: () => invalid })
  const paths = ["index.html"]
  if (entries.includes("assets")) {
    if (!(yield* inspect("assets")).isDirectory()) return yield* Effect.fail(invalid)
    for (const file of yield* fs.readDirectory(dir + "/assets")) {
      if (!asset.test(file)) return yield* Effect.fail(invalid)
      paths.push("assets/" + file)
    }
  }
  if (paths.length > 128) return yield* Effect.fail(invalid)

  let total = 0
  const files = []
  for (const path of paths) {
    const stat = yield* inspect(path)
    total += stat.size
    if (!stat.isFile() || stat.nlink !== 1 || total > 16777216 || (path === "index.html" && !stat.size)) {
      return yield* Effect.fail(invalid)
    }
    const bytes = yield* fs.readFile(dir + "/" + path)
    if (
      /\b(?:DATABASE_URL|ENVOYOS_CREDENTIAL|POSTGRES_PASSWORD)\b|postgres(?:ql)?:\/\/|BEGIN [A-Z ]*PRIVATE KEY/.test(
        Buffer.from(bytes).toString("latin1")
      )
    ) {
      return yield* Effect.fail("Remove server credentials from the public bundle.")
    }
    files.push({ path, bytes })
  }
  return files
})
