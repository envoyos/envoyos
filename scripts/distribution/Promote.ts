/**
 * Recover discovery from immutable signed assets after a partial release.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { decodeRelease } from "@envoyos/host/Manifest"
import { Config, Effect, FileSystem, Path, Schema } from "effect"
import { verify } from "node:crypto"

import { releasePublicKey, ReleaseRejected } from "./Publisher.ts"
import { History, planRelease } from "./ReleasePlan.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const dir = yield* Config.NonEmptyString("RELEASE_DIR")
  const key = yield* releasePublicKey
  const version = yield* Config.NonEmptyString("VERSION")
  const revision = yield* Config.NonEmptyString("GITHUB_SHA")
  const history = yield* Schema.decodeEffect(History)(yield* fs.readFileString(join(dir, "history.json")))
  const tag = "v" + version

  if (!history.some((item) => item.tag_name === tag)) {
    return yield* new ReleaseRejected({ reason: "Missing", message: "Publish " + tag + " before promoting it." })
  }

  const { channel } = yield* Effect.try(() => planRelease(history.filter((item) => item.tag_name !== tag), version))
  const raw = yield* fs.readFileString(join(dir, channel + ".json"))
  const release = yield* Effect.try(() => decodeRelease(raw, key))

  if (release.revision !== revision || release.version !== version || release.channel !== channel) {
    return yield* new ReleaseRejected({
      reason: "Mismatch",
      message: "The signed " + channel + " head does not name " + tag + " at " + revision + "."
    })
  }

  const text = yield* fs.readFileString(join(dir, "checksums.txt"))
  const signature = yield* fs.readFile(join(dir, "checksums.sig"))
  const formula = yield* fs.readFile(join(dir, "envoyos.rb"))
  const digest = sha256Hex(formula)
  const packages = sha256Hex(yield* fs.readFile(join(dir, "npm-integrity.txt")))

  if (
    !verify(null, Buffer.from(text), key, signature) || !text.startsWith("# envoyos " + version + "\n") ||
    !text.split("\n").includes(packages + "  npm-integrity.txt") ||
    !text.split("\n").includes(digest + "  envoyos.rb")
  ) {
    return yield* new ReleaseRejected({
      reason: "Signature",
      message: "The checksums of " + tag + " are unsigned or do not cover the formula and npm packages."
    })
  }

  yield* fs.writeFileString(join(dir, "channel"), channel)
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
