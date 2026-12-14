/**
 * Verify the previous signed channel heads before any registry uploads.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Effect, FileSystem, Path } from "effect"
import { createHash } from "node:crypto"

import { compareVersions, decodeRelease } from "./Manifest.ts"
import { publisher } from "./Publisher.ts"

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
        Effect.map((sql) => name + ":" + createHash("sha256").update(sql).digest("hex"))
      )
  )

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

  yield* fs.writeFileString(join(output, "migrations.json"), JSON.stringify(migrations))
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain)
