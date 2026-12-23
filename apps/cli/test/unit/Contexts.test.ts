/**
 * Saved installation contexts: the versioned file, private permissions and a file this CLI cannot read.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, FileSystem } from "effect"

import { contexts } from "../../src/Contexts.ts"

it.effect("saves contexts in a private, versioned file and refuses one of another format", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const config = yield* fs.makeTempDirectoryScoped({ prefix: "envoyos-contexts-" })
    const file = config + "/envoyos/contexts.json"
    const load = contexts.pipe(
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ XDG_CONFIG_HOME: config })))
    )

    yield* (yield* load).change("add", "home", "https://example.org")

    assert.deepStrictEqual(JSON.parse(yield* fs.readFileString(file)), {
      format: 1,
      active: "home",
      entries: [{ name: "home", origin: "https://example.org" }]
    })
    assert.strictEqual((yield* fs.stat(file)).mode & 0o777, 0o600)

    yield* fs.writeFileString(file, JSON.stringify({ active: null, entries: [] }))
    const refused = yield* Effect.flip(load)
    assert.deepInclude(refused, { _tag: "CliPrecondition", message: "Cannot read " + file + "." })
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
