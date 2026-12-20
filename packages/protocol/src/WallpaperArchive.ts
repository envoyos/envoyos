/**
 * Read bounded ZIPs in memory. Package paths never become filesystem paths.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate"

import { type Manifest, validateManifest } from "./Wallpaper.ts"
import { decodeScene } from "./WallpaperScene.ts"

/**
 * Largest wallpaper archive accepted, in bytes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maxBytes = 64 * 1024 * 1024

/**
 * Most entries one wallpaper archive may hold.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const maxEntries = 256

/**
 * Official releases describe immutable archives by their byte count and digest.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const WallpaperCatalog = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  offers: Schema.Array(Schema.Struct({
    id: Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,47}$/)),
    quality: Schema.Literals(["standard", "ultra"]),
    version: Schema.String.check(Schema.isPattern(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)),
    bytes: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: maxBytes })),
    sha256: Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))
  })).check(Schema.isMinLength(1), Schema.isMaxLength(128))
})

/**
 * Throw when an archive path is too long, has control or reserved characters, or escapes the archive.
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function checkPath(path: string) {
  if (
    path.length > 256 || /[\\:#?%]/.test(path) || Array.from(path).some((letter) => letter.charCodeAt(0) < 32) ||
    path.split("/").some((part) => !part.trim() || part === "." || part === ".." || part === "__proto__")
  ) {
    throw new Error("Use relative file paths without special characters.")
  }
}

function checked(files: Record<string, Uint8Array>, name: string) {
  const metadata = files["wallpaper.json"]
  if (metadata && metadata.length > 65536) throw new Error("Keep wallpaper.json under 64 KiB.")
  if (!metadata && !files["index.html"]) throw new Error("Include wallpaper.json or index.html.")

  const manifest = validateManifest(
    metadata ? JSON.parse(strFromU8(metadata)) : {
      schemaVersion: 1,
      name: name.slice(0, 96) || "Web wallpaper",
      author: "Unknown",
      version: "1.0.0",
      id: "imported.web",
      type: "web",
      entry: "index.html"
    },
    new Set(Object.keys(files))
  )

  if (!metadata && Object.keys(files).length >= maxEntries) throw new Error("Leave room for wallpaper.json.")
  if (manifest.type === "scene") {
    const description = files[manifest.entry]!

    if (description.length > 65536) throw new Error("Keep scene descriptions under 64 KiB.")
    decodeScene(strFromU8(description), new Set(Object.keys(files)))
  }

  return { manifest, files }
}

/**
 * Package a local directory after validation.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function pack(files: Record<string, Uint8Array>, name: string) {
  const paths = Object.keys(files)
  if (paths.length > maxEntries) throw new Error("Include at most 256 files.")
  let bytes = 0

  for (const path of paths) {
    checkPath(path)
    bytes += files[path]!.length
    if (bytes > maxBytes) throw new Error("Keep extracted files under 64 MiB.")
  }

  const { manifest } = checked(files, name)
  // A release built on another machine must have the same digest, including the local ZIP timestamp.
  const zip = zipSync(
    { ...files, "wallpaper.json": strToU8(JSON.stringify(manifest, null, 2)) },
    { level: 0, mtime: new Date(2000, 0, 1) }
  )
  if (zip.length > maxBytes) throw new Error("Keep the archive under 64 MiB.")

  return zip
}

/**
 * Read one ZIP, accepting a single enclosing directory.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpack(bytes: Uint8Array, name: string) {
  return checked(readArchive(bytes, maxBytes, maxEntries), name)
}

/** @internal */
export function readArchive(bytes: Uint8Array, limit: number, entriesLimit: number) {
  if (bytes.length > limit) throw new Error("Keep the archive under " + limit / 1048576 + " MiB.")

  const sizes = new Map<string, number>()
  let expanded = 0
  let count = 0

  const entries = unzipSync(bytes, {
    filter(file) {
      if (++count > entriesLimit) throw new Error("Include at most " + entriesLimit + " entries.")
      const directory = file.name.endsWith("/")
      checkPath(directory ? file.name.slice(0, -1) : file.name)

      if ((file.attrs >>> 16 & 0xf000) === 0xa000) throw new Error("Remove symbolic links from the archive.")
      if (directory || file.name.startsWith("__MACOSX/") || file.name.endsWith(".DS_Store")) return false
      if (sizes.has(file.name)) throw new Error("Duplicate package path: " + file.name)

      expanded += Math.max(file.size, file.originalSize)
      if (expanded > limit || file.originalSize > Math.max(1024 * 1024, file.size * 200)) {
        throw new Error("The archive expands beyond the package limit.")
      }
      sizes.set(file.name, file.originalSize)
      return true
    }
  })
  const paths = Object.keys(entries)
  const prefix = paths[0]?.split("/")[0] + "/"
  const nested = paths.every((path) => path.startsWith(prefix))
  const files: Record<string, Uint8Array> = Object.create(null)

  for (const path of paths) {
    const content = entries[path]!
    if (content.length !== sizes.get(path)) throw new Error("Incomplete file: " + path)
    files[nested ? path.slice(prefix.length) : path] = content
  }

  return files
}

/**
 * Encode a validated package with canonical metadata.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function encodePackage(manifest: Manifest, files: Record<string, Uint8Array>) {
  return pack({ ...files, "wallpaper.json": strToU8(JSON.stringify(manifest)) }, manifest.name)
}
