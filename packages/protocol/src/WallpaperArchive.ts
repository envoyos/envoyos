/**
 * Read bounded ZIPs in memory. Package paths never become filesystem paths.
 * @stability unstable
 * @since 0.0.1
 */
import { Cause, Effect, Result, Schema } from "effect"
import { strFromU8, strToU8, type UnzipFileInfo, unzipSync, zipSync } from "fflate"

import { type Manifest, PackageError, validateManifest } from "./Wallpaper.ts"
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

const reject = (reason: PackageError["reason"], detail?: string) =>
  Result.fail(new PackageError(detail === undefined ? { reason } : { reason, detail }))

/**
 * Fail with `PackageError` `Path` when an archive path is too long, has control or reserved characters, or escapes
 * the archive.
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export function checkPath(path: string): Result.Result<void, PackageError> {
  return path.length > 256 || /[\\:#?%]/.test(path) || Array.from(path).some((letter) => letter.charCodeAt(0) < 32) ||
      path.split("/").some((part) => !part.trim() || part === "." || part === ".." || part === "__proto__")
    ? reject("Path")
    : Result.void
}

const decodeMetadata = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))

function checked(files: Record<string, Uint8Array>, name: string) {
  return Result.gen(function*() {
    const metadata = files["wallpaper.json"]
    if (metadata && metadata.length > 65536) return yield* reject("ManifestSize")
    if (!metadata && !files["index.html"]) return yield* reject("Entry")

    const value = metadata ?
      yield* decodeMetadata(strFromU8(metadata)).pipe(Result.mapError(() => new PackageError({ reason: "Manifest" }))) :
      {
        schemaVersion: 1,
        name: name.slice(0, 96) || "Web wallpaper",
        author: "Unknown",
        version: "1.0.0",
        id: "imported.web",
        type: "web",
        entry: "index.html"
      }
    const manifest = yield* validateManifest(value, new Set(Object.keys(files)))

    if (!metadata && Object.keys(files).length >= maxEntries) return yield* reject("ManifestRoom")
    if (manifest.type === "scene") {
      const description = files[manifest.entry]!

      if (description.length > 65536) return yield* reject("SceneSize")
      yield* decodeScene(strFromU8(description), new Set(Object.keys(files)))
    }

    return { manifest, files }
  })
}

/**
 * Package a local directory after validation. Fails with `PackageError` when a path, budget or the manifest is
 * rejected.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function pack(files: Record<string, Uint8Array>, name: string): Result.Result<Uint8Array, PackageError> {
  return Result.gen(function*() {
    const paths = Object.keys(files)
    if (paths.length > maxEntries) return yield* reject("Entries", String(maxEntries))
    let bytes = 0

    for (const path of paths) {
      yield* checkPath(path)
      bytes += files[path]!.length
      if (bytes > maxBytes) return yield* reject("ExtractedSize")
    }

    const { manifest } = yield* checked(files, name)
    // A release built on another machine must have the same digest, including the local ZIP timestamp.
    const zip = zipSync(
      { ...files, "wallpaper.json": strToU8(JSON.stringify(manifest, null, 2)) },
      { level: 0, mtime: new Date(2000, 0, 1) }
    )
    if (zip.length > maxBytes) return yield* reject("ArchiveSize", String(maxBytes / 1048576))

    return zip
  })
}

/**
 * Read one ZIP, accepting a single enclosing directory. Fails with `PackageError` when the archive or its manifest is
 * rejected.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpack(bytes: Uint8Array, name: string) {
  return readArchive(bytes, maxBytes, maxEntries).pipe(Result.flatMap((files) => checked(files, name)))
}

/**
 * Read one ZIP like `unpack` without blocking the page. Fails with the same `PackageError`.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackAsync(bytes: Uint8Array, name: string) {
  return readArchiveAsync(bytes, maxBytes, maxEntries).pipe(
    Effect.flatMap((files) => Effect.fromResult(checked(files, name)))
  )
}

/** @internal */
export function readArchive(
  bytes: Uint8Array,
  limit: number,
  entriesLimit: number
): Result.Result<Record<string, Uint8Array>, PackageError> {
  if (bytes.length > limit) return reject("ArchiveSize", String(limit / 1048576))

  const sizes = new Map<string, number>()
  let expanded = 0
  let count = 0
  // fflate offers no way to stop from its filter. After the first rejection every entry is skipped, so nothing more
  // is inflated.
  let rejected: PackageError | undefined

  const inspect = (file: UnzipFileInfo): Result.Result<boolean, PackageError> => {
    if (++count > entriesLimit) return reject("Entries", String(entriesLimit))

    const directory = file.name.endsWith("/")
    const path = checkPath(directory ? file.name.slice(0, -1) : file.name)
    if (Result.isFailure(path)) return Result.fail(path.failure)

    if ((file.attrs >>> 16 & 0xf000) === 0xa000) return reject("SymbolicLink")
    if (directory || file.name.startsWith("__MACOSX/") || file.name.endsWith(".DS_Store")) return Result.succeed(false)
    if (sizes.has(file.name)) return reject("DuplicatePath", file.name)

    expanded += Math.max(file.size, file.originalSize)
    if (expanded > limit || file.originalSize > Math.max(1024 * 1024, file.size * 200)) return reject("Expansion")

    sizes.set(file.name, file.originalSize)
    return Result.succeed(true)
  }

  const unzipped = Result.try({
    try: () =>
      unzipSync(bytes, {
        filter(file) {
          if (rejected) return false

          const accepted = inspect(file)
          if (Result.isSuccess(accepted)) return accepted.success

          rejected = accepted.failure
          return false
        }
      }),
    catch: () => new PackageError({ reason: "Archive" })
  })
  if (rejected) return Result.fail(rejected)
  if (Result.isFailure(unzipped)) return unzipped

  const entries = unzipped.success
  const paths = Object.keys(entries)
  const prefix = paths[0]?.split("/")[0] + "/"
  const nested = paths.every((path) => path.startsWith(prefix))
  const files: Record<string, Uint8Array> = Object.create(null)

  for (const path of paths) {
    const content = entries[path]!
    if (content.length !== sizes.get(path)) return reject("IncompleteFile", path)
    files[nested ? path.slice(prefix.length) : path] = content
  }

  return Result.succeed(files)
}

const archiveWorker = () =>
  // Vite bundles the worker from this exact `new Worker(new URL(...))` form and resolves `.js` to the `.ts` source.
  // The compiled package finds `WallpaperArchive.worker.js` beside this file.
  Effect.try({
    try: () => new Worker(new URL("./WallpaperArchive.worker.js", import.meta.url), { type: "module" }),
    catch: (cause) => new Cause.UnknownError(cause, "The archive worker could not start.")
  })

/**
 * `readArchive` in a module worker, with the same limits and failures. A module worker keeps unzipping off the page
 * and needs only `worker-src 'self'`; fflate's own async API starts `blob:` workers, which Home's policy refuses.
 * Without `Worker` (Node), or when the worker cannot start or crashes, it reads inline.
 * @internal
 */
export function readArchiveAsync(
  bytes: Uint8Array,
  limit: number,
  entriesLimit: number
): Effect.Effect<Record<string, Uint8Array>, PackageError> {
  const inWorker = Effect.acquireUseRelease(
    archiveWorker(),
    (worker) =>
      Effect.callback<Result.Result<Record<string, Uint8Array>, PackageError>, Cause.UnknownError>((resume) => {
        const failed = (event: Event) =>
          resume(Effect.fail(new Cause.UnknownError(event, "The archive worker stopped.")))

        worker.onmessage = ({ data }: MessageEvent<ArchiveAnswer>) => {
          if ("files" in data) {
            return resume(Effect.succeed(Result.succeed(Object.assign(Object.create(null), data.files))))
          }

          resume(Effect.succeed(Result.fail(new PackageError(data))))
        }
        worker.onerror = failed
        worker.onmessageerror = failed
        worker.postMessage({ bytes, limit, entriesLimit } satisfies ArchiveRequest)
      }),
    (worker) => Effect.sync(() => worker.terminate())
  )

  return inWorker.pipe(
    Effect.catch(() => Effect.sync(() => readArchive(bytes, limit, entriesLimit))),
    Effect.flatMap(Effect.fromResult)
  )
}

/** @internal */
export interface ArchiveRequest {
  readonly bytes: Uint8Array
  readonly limit: number
  readonly entriesLimit: number
}

/** @internal */
export type ArchiveAnswer =
  | { readonly files: Record<string, Uint8Array> }
  | { readonly reason: PackageError["reason"]; readonly detail?: string }

/**
 * Encode a validated package with canonical metadata. Fails with `PackageError` like `pack`.
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export function encodePackage(manifest: Manifest, files: Record<string, Uint8Array>) {
  return pack({ ...files, "wallpaper.json": strToU8(JSON.stringify(manifest)) }, manifest.name)
}
