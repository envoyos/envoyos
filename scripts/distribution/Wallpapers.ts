/**
 * Sign the exact catalog bytes after checking every archive in the release.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"
import { Effect, FileSystem, Schema } from "effect"
import { sign } from "node:crypto"

import { ReleaseRejected, releaseSigner } from "./Publisher.ts"

const directory = "apps/home/dist/wallpapers/"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const bytes = yield* fs.readFile(directory + "catalog.json")
  const catalog = yield* Schema.decodeEffect(Schema.fromJsonString(WallpaperCatalog))(new TextDecoder().decode(bytes))

  if (new Set(catalog.offers.map((offer) => offer.version)).size !== 1) {
    return yield* new ReleaseRejected({ reason: "Mismatch", message: "Use one version for the wallpaper release." })
  }

  for (const offer of catalog.offers) {
    const archive = yield* fs.readFile(directory + offer.sha256 + ".zip")

    if (archive.byteLength !== offer.bytes || sha256Hex(archive) !== offer.sha256) {
      return yield* new ReleaseRejected({
        reason: "Mismatch",
        message: "Rebuild the wallpaper pack for " + offer.id + " in " + offer.quality + " quality."
      })
    }
  }

  const { key } = yield* releaseSigner

  const envelope = {
    payload: Buffer.from(bytes).toString("base64"),
    signature: sign(null, bytes, key).toString("base64")
  }

  yield* fs.writeFileString(directory + "signed.json", JSON.stringify(envelope))
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
