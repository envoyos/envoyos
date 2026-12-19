/**
 * Sign the exact catalog bytes after checking every archive in the release.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"
import { Config, Effect, FileSystem, Redacted, Schema } from "effect"
import { createPrivateKey, createPublicKey, sign } from "node:crypto"

const directory = "apps/home/dist/wallpapers/"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const bytes = yield* fs.readFile(directory + "catalog.json")
  const catalog = yield* Schema.decodeEffect(Schema.fromJsonString(WallpaperCatalog))(new TextDecoder().decode(bytes))

  if (new Set(catalog.offers.map((offer) => offer.version)).size !== 1) {
    return yield* Effect.fail("Use one version for the wallpaper release.")
  }

  for (const offer of catalog.offers) {
    const archive = yield* fs.readFile(directory + offer.sha256 + ".zip")

    if (archive.byteLength !== offer.bytes || sha256Hex(archive) !== offer.sha256) {
      return yield* Effect.fail("Rebuild the wallpaper pack for " + offer.id + " in " + offer.quality + " quality.")
    }
  }

  const pem = yield* Config.NonEmptyString("RELEASE_PUBLIC_KEY")
  const secret = yield* Config.Redacted("RELEASE_SIGNING_KEY")
  const key = yield* Effect.try({
    try: () => createPrivateKey(Redacted.value(secret)),
    catch: () => "Invalid release signing key."
  })

  if (
    key.asymmetricKeyType !== "ed25519" ||
    createPublicKey(key).export({ type: "spki", format: "pem" }).trim() !== pem.trim()
  ) {
    return yield* Effect.fail("Set RELEASE_SIGNING_KEY to the Ed25519 key matching RELEASE_PUBLIC_KEY.")
  }

  const envelope = {
    payload: Buffer.from(bytes).toString("base64"),
    signature: sign(null, bytes, key).toString("base64")
  }

  yield* fs.writeFileString(directory + "signed.json", JSON.stringify(envelope))
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
