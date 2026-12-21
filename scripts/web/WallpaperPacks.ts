/**
 * Build the same asset-only downloads for local previews and independent releases.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { encodePackage, WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"
import { Effect, FileSystem, Schema } from "effect"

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

/** @internal */
export const buildWallpapers = Effect.fn("Build.wallpapers")(function*(record = false) {
  const fs = yield* FileSystem.FileSystem
  const source = "apps/home/src/wallpapers/"
  const output = "apps/home/dist/wallpapers/"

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
  const pinned = source + "catalog.json"

  if (record) yield* fs.writeFileString(pinned, JSON.stringify(catalog, null, 2) + "\n")

  const expected = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(WallpaperCatalog))(
    yield* fs.readFileString(pinned)
  )
  if (JSON.stringify(catalog) !== JSON.stringify(expected)) {
    return yield* Effect.fail("Wallpaper files changed. Review the new version and run pnpm wallpapers:build --record.")
  }

  yield* fs.writeFileString(output + "catalog.json", JSON.stringify(catalog))
})
