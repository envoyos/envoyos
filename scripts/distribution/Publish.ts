/**
 * Assemble a signed channel head from immutable registry and release artifacts.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { channelOf, encodeRelease, type Release } from "@envoyos/host/Manifest"
import { Clock, Config, Effect, FileSystem, Path, Schema } from "effect"

import { readPins } from "./Images.ts"
import { fillImages, ReleaseRejected, releaseSigner } from "./Publisher.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const output = yield* Config.NonEmptyString("RELEASE_DIR")
  const version = yield* Config.NonEmptyString("VERSION")
  const tag = "v" + version
  const channel = yield* Effect.fromOption(channelOf(version)).pipe(
    Effect.mapError(() =>
      new ReleaseRejected({ message: "VERSION " + version + " is not a release version.", reason: "Input" })
    )
  )
  const revision = yield* Config.NonEmptyString("GITHUB_SHA")
  const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY")
  const { key, pem } = yield* releaseSigner
  const migrations = yield* Schema.decodeEffect(Schema.fromJsonString(Schema.Array(Schema.String)))(
    yield* fs.readFileString(join(output, "migrations.json"))
  )

  const pins = yield* readPins
  const pin = (name: string) =>
    Effect.fromNullishOr(pins.get(name)?.ref).pipe(
      Effect.mapError(() =>
        new ReleaseRejected({ reason: "Missing", message: "Add " + name + " to infrastructure/images.Dockerfile." })
      )
    )
  const release: Release = {
    format: 1,
    issued: yield* Clock.currentTimeMillis,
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

  const signed = yield* Effect.try(() => encodeRelease(release, key))

  const template = yield* fs.readFileString("infrastructure/dokploy/compose.yaml")
  const compose = yield* fillImages(template, release.images)
  yield* fs.writeFileString(join(output, "dokploy.yaml"), compose)
  yield* fs.writeFileString(join(output, channel + ".json"), signed)
  yield* fs.writeFileString(join(output, "release.pub"), pem)
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
