/**
 * Tide's signed catalog release, read for its publisher, image and manifest shape.
 *
 * The catalog holds Tide 0.1.0-beta.2, signed before manifests replaced `tools` with `provides` and before release
 * descriptors carried `format` and `issued`. Tests check its signature, then drop `tools`, add the descriptor fields
 * and recompute the manifest digest so the release decodes against the current schema. Tide 042 publishes a release
 * that needs none of this.
 */
import { authenticate, digestManifest, Release, SignedRelease } from "@envoyos/applications/Release"
import { Effect, FileSystem, Schema } from "effect"

export const tideCatalog = "scripts/catalog/tide.json"

export const readTide = Effect.fn("Fixtures.readTide")(function*(file: string = tideCatalog) {
  const fs = yield* FileSystem.FileSystem
  const signed = yield* fs.readFileString(file).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(SignedRelease)))
  )
  const { descriptor, publisher } = yield* authenticate(signed, 128 * 1024)
  const { manifest: { tools: _tools, ...legacy }, ...rest } = JSON.parse(descriptor)
  const manifest = yield* Schema.decodeUnknownEffect(Release.fields.manifest)(legacy)
  const release = yield* Schema.decodeUnknownEffect(Release)({
    format: 1,
    issued: 0,
    ...rest,
    manifest,
    manifestDigest: digestManifest(manifest as Schema.Json)
  })

  return { release, publisher }
})
