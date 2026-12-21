/**
 * Decode device-local HTML widget packages without executing them.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Option, Result, Schema } from "effect"
import { strFromU8 } from "fflate"

import { Manifest, PackageError, validateManifest } from "./Wallpaper.ts"
import { readArchive, readArchiveAsync } from "./WallpaperArchive.ts"

/**
 * Largest widget archive accepted, in bytes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const widgetBytes = 4 * 1024 * 1024

const widgetEntries = 64

const metadata = Schema.Struct({
  schemaVersion: Manifest.fields.schemaVersion,
  name: Manifest.fields.name,
  author: Manifest.fields.author,
  version: Manifest.fields.version,
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(160))),
  entry: Schema.optionalKey(Manifest.fields.entry),
  settings: Manifest.fields.settings
})

const decodeMetadata = Schema.decodeUnknownOption(Schema.fromJsonString(metadata))

/**
 * Accept one enclosing directory or a flat ZIP. Discard publisher-supplied IDs and permissions. Fails with
 * `PackageError` when the archive or `widget.json` is rejected.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackWidget(bytes: Uint8Array, title: string) {
  return readArchive(bytes, widgetBytes, widgetEntries).pipe(Result.flatMap((files) => checked(files, title)))
}

/**
 * Read one widget ZIP like `unpackWidget` without blocking the page. Fails with the same `PackageError`.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackWidgetAsync(bytes: Uint8Array, title: string) {
  return readArchiveAsync(bytes, widgetBytes, widgetEntries).pipe(
    Effect.flatMap((files) => Effect.fromResult(checked(files, title)))
  )
}

function checked(files: Record<string, Uint8Array>, title: string) {
  return Result.gen(function*() {
    const source = files["widget.json"]

    if (source && source.length > 16384) return yield* Result.fail(new PackageError({ reason: "WidgetManifestSize" }))
    if (!source && !files["index.html"]) return yield* Result.fail(new PackageError({ reason: "WidgetEntry" }))

    const description = source ? decodeMetadata(strFromU8(source)) : Option.none()

    if (source && Option.isNone(description)) {
      return yield* Result.fail(new PackageError({ reason: "WidgetManifest" }))
    }

    const info = Option.getOrUndefined(description)
    const manifest = yield* validateManifest({
      schemaVersion: 1,
      name: title.trim().slice(0, 96) || "Web widget",
      author: "Unknown",
      version: "1",
      entry: "index.html",
      ...info,
      id: "web.widget",
      type: "web"
    }, new Set(Object.keys(files)))

    if (Object.values(manifest.settings ?? {}).some((field) => field.type === "image")) {
      return yield* Result.fail(new PackageError({ reason: "FileControl" }))
    }

    return { manifest, description: info?.description ?? "", files }
  })
}
