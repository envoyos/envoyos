/**
 * Build the same asset-only downloads for local previews and independent releases.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { encodePackage, WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"
import { Effect, FileSystem, Option, Schema } from "effect"

import { GeneratedStale } from "./GeneratedStale.ts"

const version = "1.0.0"

const packs = [
  {
    id: "garden",
    quality: "standard",
    poster: "kamakura.webp",
    assets: [
      "kamakura.png",
      "carriage.png",
      "signal.png",
      "traffic.png",
      "birds.mp3",
      "crossing-bell.mp3",
      "train.mp3",
      "summer.mp3",
      "surf.mp3"
    ]
  },
  { id: "orbit", quality: "standard", poster: "space.webp", assets: ["black-marble.webp", "weather.webp"] },
  { id: "orbit", quality: "ultra", poster: "space.webp", assets: ["black-marble-hd.webp", "weather-hd.webp"] },
  { id: "horizon", quality: "standard", poster: "gargantua.webp", assets: ["gargantua.png"] }
] as const

const source = "apps/home/src/wallpapers/"
const output = "apps/home/dist/wallpapers/"
const pinned = source + "catalog.json"

const decodeCatalog = Schema.decodeUnknownEffect(Schema.fromJsonString(WallpaperCatalog))

// Dev starts reuse the last packs when the output catalog is the pinned one, every pack has its recorded size and no
// source changed since the catalog was written. A missing or unreadable output means a rebuild.
const unchanged = Effect.fnUntraced(function*() {
  const fs = yield* FileSystem.FileSystem
  const written = yield* fs.stat(output + "catalog.json")
  const built = Option.getOrElse(written.mtime, () => new Date(0)).getTime()
  const catalog = yield* decodeCatalog(yield* fs.readFileString(output + "catalog.json"))

  if (JSON.stringify(catalog) !== JSON.stringify(yield* decodeCatalog(yield* fs.readFileString(pinned)))) return false

  for (const { sha256, bytes } of catalog.offers) {
    if (Number((yield* fs.stat(output + sha256 + ".zip")).size) !== bytes) return false
  }

  for (const name of yield* fs.readDirectory(source, { recursive: true })) {
    if (Option.getOrElse((yield* fs.stat(source + name)).mtime, () => new Date()).getTime() > built) return false
  }

  return true
}, Effect.catch(() => Effect.succeed(false)))

/**
 * Build every wallpaper pack and check it against the pinned catalog. `record` rewrites the pinned catalog. `reuse`
 * keeps the existing output when nothing changed; only the dev edge sets it, so release builds always rebuild.
 * @internal
 */
export const buildWallpapers = Effect.fn("Build.wallpapers")(function*(
  options: { readonly record?: boolean | undefined; readonly reuse?: boolean | undefined } = {}
) {
  const fs = yield* FileSystem.FileSystem

  if (options.reuse && (yield* unchanged())) return

  yield* fs.makeDirectory(output, { recursive: true })

  const offers = []
  for (const { id, quality, assets, poster } of packs) {
    const files: Record<string, Uint8Array> = { "preview.webp": yield* fs.readFile(source + poster) }

    for (const path of assets) {
      files[path] = yield* fs.readFile(source + path)
    }

    const bytes = yield* Effect.fromResult(
      encodePackage({
        schemaVersion: 1,
        id: "envoyos." + id,
        name: id,
        author: "EnvoyOS",
        type: "image",
        entry: "preview.webp",
        version
      }, files)
    )
    const sha256 = sha256Hex(bytes)

    yield* fs.writeFile(output + sha256 + ".zip", bytes)
    offers.push({ id, quality, version, bytes: bytes.length, sha256 })
  }

  const catalog = yield* Schema.decodeUnknownEffect(WallpaperCatalog)({ schemaVersion: 1, offers })
  if (options.record) yield* fs.writeFileString(pinned, JSON.stringify(catalog, null, 2) + "\n")

  const expected = yield* decodeCatalog(yield* fs.readFileString(pinned))
  if (JSON.stringify(catalog) !== JSON.stringify(expected)) {
    return yield* new GeneratedStale({
      message: "Wallpaper files changed. Review the new version and run pnpm wallpapers:build --record.",
      files: [pinned]
    })
  }

  yield* fs.writeFileString(output + "catalog.json", JSON.stringify(catalog))
})
