/**
 * Verify the previous signed channel heads before any registry uploads.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { channelOf, compareVersions, releaseHistory } from "@envoyos/host/Manifest"
import { Config, Effect, FileSystem, Option, Path } from "effect"

import { publisher, ReleaseRejected } from "./Publisher.ts"

Effect.gen(function*() {
  const fs = yield* FileSystem.FileSystem
  const { join } = yield* Path.Path
  const output = yield* Config.NonEmptyString("RELEASE_DIR")
  const { version, pem: publicKey } = yield* publisher
  const directory = "apps/server/drizzle"
  const migrations = yield* Effect.forEach(
    (yield* fs.readDirectory(directory)).sort(),
    (name) =>
      fs.readFile(join(directory, name, "migration.sql")).pipe(
        Effect.map((sql) => name + ":" + sha256Hex(sql))
      )
  )

  for (const name of ["stable", "beta", "rc"]) {
    const expected = yield* fs.readFileString(join(output, name))
    if (!expected) continue

    const path = join(output, "previous", name + ".json")

    const raw = yield* fs.readFileString(path)
    const previous = yield* Effect.try(() => releaseHistory(raw, publicKey))

    if (previous.channel !== name || previous.version !== expected || compareVersions(version, previous.version) <= 0) {
      return yield* new ReleaseRejected({
        reason: "Order",
        message: version + " must advance the signed " + name + " head " + expected + "."
      })
    }

    // Beta resets change the baseline. The installed CLI still rejects divergent upgrade histories.
    if (
      name === "beta" && Option.contains(channelOf(version), "beta") && migrations.length === 1 &&
      migrations[0].includes("_baseline:")
    ) continue

    if (!previous.migrations.every((entry, index) => migrations[index] === entry)) {
      return yield* new ReleaseRejected({
        reason: "Order",
        message: "Cannot rewrite published " + name + " migrations. Add a new migration instead."
      })
    }
  }

  yield* fs.writeFileString(join(output, "migrations.json"), JSON.stringify(migrations))
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
