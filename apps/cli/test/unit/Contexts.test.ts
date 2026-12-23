/**
 * Saved installation contexts and the origins the served installation names.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, FileSystem } from "effect"

import { consoleOrigin, contexts } from "../../src/Contexts.ts"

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

it("links revocations to the Console the Home page names, and to no other host", () => {
  const page = (origins: object) =>
    "<script type=\"application/json\" id=\"os-installation\">" + JSON.stringify({ origins }) + "</script>"
  const named = (home: string, console: string) => page({ home, api: "https://api.example.org", console })

  assert.strictEqual(
    consoleOrigin("https://example.org", named("https://example.org", "https://console.example.org")),
    "https://console.example.org"
  )
  assert.strictEqual(
    consoleOrigin("https://home.example.org", named("https://home.example.org", "https://console.example.org")),
    "https://console.example.org"
  )
  assert.isUndefined(consoleOrigin("https://example.org", named("https://example.org", "https://evil.example")))
  assert.isUndefined(consoleOrigin("https://example.org", named("https://other.org", "https://console.example.org")))
  assert.isUndefined(consoleOrigin("https://example.org", "<html></html>"))
})
