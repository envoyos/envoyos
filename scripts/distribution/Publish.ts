/**
 * Assemble a signed channel head from immutable registry and release artifacts.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { registeredProducts } from "@envoyos/protocol/Application"
import { Config, Effect, FileSystem, Path, Redacted } from "effect"
import { createHash, createPublicKey } from "node:crypto"

import { compareVersions, decodeRelease, encodeRelease, type Release } from "./Manifest.ts"

const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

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

  const directory = "apps/server/drizzle"
  const migrations = yield* Effect.forEach(
    (yield* fs.readDirectory(directory)).sort(),
    (name) => fs.readFile(join(directory, name, "migration.sql")).pipe(Effect.map((sql) => name + ":" + digest(sql)))
  )

  const release: Release = {
    version,
    channel,
    revision,
    images: {
      server: yield* Config.NonEmptyString("SERVER_IMAGE"),
      web: yield* Config.NonEmptyString("WEB_IMAGE"),
      recovery: yield* Config.NonEmptyString("RECOVERY_IMAGE")
    },
    installer: {
      url: "https://github.com/" + repository + "/releases/download/" + tag + "/personal-os.tar.gz",
      sha256: digest(yield* fs.readFile(join(output, "personal-os.tar.gz")))
    },
    migrations,
    apps: registeredProducts.map(({ id, name }) => ({ id, name }))
  }

  const signed = yield* Effect.try(() => encodeRelease(release, Redacted.value(key)))

  for (const name of ["stable", "beta", "rc"]) {
    const expected = yield* fs.readFileString(join(output, name))
    if (!expected) continue

    const path = join(output, "previous", name + ".json")

    const raw = yield* fs.readFileString(path)
    const previous = yield* Effect.try(() => decodeRelease(raw, publicKey))

    if (previous.channel !== name || previous.version !== expected || compareVersions(version, previous.version) <= 0) {
      return yield* Effect.fail("Release must advance " + name)
    }

    if (!previous.migrations.every((entry, index) => migrations[index] === entry)) {
      return yield* Effect.fail("Cannot rewrite published " + name + " migrations")
    }
  }

  yield* fs.writeFileString(join(output, channel + ".json"), signed)
  yield* fs.writeFileString(join(output, "release.pub"), publicKey)
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
