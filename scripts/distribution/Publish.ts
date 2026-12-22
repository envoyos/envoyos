/**
 * Assemble a signed channel head from immutable registry and release artifacts.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { encodeRelease, type Release } from "@envoyos/host/Manifest"
import { Config, Effect, FileSystem, Path, Redacted, Schema } from "effect"
import { createPublicKey } from "node:crypto"

import { readPins } from "./Images.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const output = yield* Config.NonEmptyString("RELEASE_DIR")
  const version = yield* Config.NonEmptyString("VERSION")
  const tag = "v" + version
  const channel = version.includes("-beta.") ? "beta" : version.includes("-rc.") ? "rc" : "stable"
  const revision = yield* Config.NonEmptyString("GITHUB_SHA")
  const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY")
  const key = yield* Config.Redacted("RELEASE_SIGNING_KEY")
  const publicKey = yield* Effect.try({
    try: () => createPublicKey(Redacted.value(key)).export({ type: "spki", format: "pem" }).toString(),
    catch: () => "Invalid signing key"
  })

  const expected = yield* Config.NonEmptyString("RELEASE_PUBLIC_KEY")
  if (expected.trim() !== publicKey.trim()) return yield* Effect.fail("Signing key mismatch")
  const migrations = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)))(
    yield* fs.readFileString(join(output, "migrations.json"))
  )

  const pins = yield* readPins
  const pin = (name: string) =>
    Effect.fromNullishOr(pins.get(name)?.ref).pipe(
      Effect.mapError(() => "infrastructure/images.Dockerfile does not list " + name)
    )
  const release: Release = {
    version,
    channel,
    revision,
    images: {
      server: yield* Config.NonEmptyString("SERVER_IMAGE"),
      web: yield* Config.NonEmptyString("WEB_IMAGE"),
      maintenance: yield* Config.NonEmptyString("MAINTENANCE_IMAGE"),
      agent: yield* Config.NonEmptyString("AGENT_IMAGE"),
      collector: yield* Config.NonEmptyString("COLLECTOR_IMAGE"),
      caddy: yield* pin("caddy"),
      cloudflared: yield* pin("cloudflared"),
      valkey: yield* pin("valkey")
    },
    installer: {
      url: "https://github.com/" + repository + "/releases/download/" + tag + "/envoyos.tar.gz",
      sha256: sha256Hex(yield* fs.readFile(join(output, "envoyos.tar.gz")))
    },
    migrations
  }

  const signed = yield* Effect.try(() => encodeRelease(release, Redacted.value(key)))

  const template = yield* fs.readFileString("infrastructure/dokploy/compose.yaml")
  const images: Record<string, string> = release.images
  const compose = template.replace(
    /\$\{([A-Z_]+)_IMAGE(?::[^}]*)?\}/g,
    (placeholder, role: string) => images[role.toLowerCase()] ?? placeholder
  )
  yield* fs.writeFileString(join(output, "dokploy.yaml"), compose)
  yield* fs.writeFileString(join(output, channel + ".json"), signed)
  yield* fs.writeFileString(join(output, "release.pub"), publicKey)
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
