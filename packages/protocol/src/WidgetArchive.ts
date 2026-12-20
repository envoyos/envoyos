/**
 * Decode device-local HTML widget packages without executing them.
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { strFromU8 } from "fflate"

import { Manifest, validateManifest } from "./Wallpaper.ts"
import { readArchive } from "./WallpaperArchive.ts"

/**
 * Largest widget archive accepted, in bytes.
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const widgetBytes = 4 * 1024 * 1024

const metadata = Schema.Struct({
  schemaVersion: Manifest.fields.schemaVersion,
  name: Manifest.fields.name,
  author: Manifest.fields.author,
  version: Manifest.fields.version,
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(160))),
  entry: Schema.optionalKey(Manifest.fields.entry),
  settings: Manifest.fields.settings
})

/**
 * Accept one enclosing directory or a flat ZIP. Discard publisher-supplied IDs and permissions.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export function unpackWidget(bytes: Uint8Array, title: string) {
  const files = readArchive(bytes, widgetBytes, 64)
  const source = files["widget.json"]

  if (source && source.length > 16384) throw new Error("Keep widget.json under 16 KiB.")
  if (!source && !files["index.html"]) throw new Error("Include widget.json or index.html.")

  const description = source
    ? Schema.decodeUnknownOption(Schema.fromJsonString(metadata))(strFromU8(source))
    : undefined

  if (description?._tag === "None") throw new Error("Check the name, author, version and controls in widget.json.")

  const info = description?.value
  const manifest = validateManifest({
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
    throw new Error("Use a bundled image instead of a file control.")
  }

  return { manifest, description: info?.description ?? "", files }
}
