import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"
import { HttpRouter } from "effect/http"

import { documentResolver } from "../src/DocumentResolver.ts"
import { installationConfig } from "../src/Installation.ts"

const settings = (overrides: Record<string, string>) =>
  ConfigProvider.fromUnknown({
    ENVOYOS_ISSUER: "https://api.example.org",
    ENVOYOS_ORIGIN: "https://notes.example.org",
    ENVOYOS_INSTALLATION: "0b5c6f2e-4a3d-4f0e-9b1a-7c2d3e4f5a6b",
    ENVOYOS_CREDENTIAL: "c".repeat(43),
    ...overrides
  })

it.effect("rejects a non-UUID installation in the config and in the document resolver alike", () =>
  Effect.gen(function*() {
    const provider = settings({ ENVOYOS_INSTALLATION: "not-a-uuid" })
    const config = yield* Effect.flip(installationConfig.parse(provider))
    const resolver = yield* Effect.flip(
      Layer.build(documentResolver(() => Effect.succeed(undefined))).pipe(
        Effect.provide(Layer.merge(HttpRouter.layer, ConfigProvider.layer(provider))),
        Effect.scoped
      )
    )

    assert.strictEqual(config._tag, "ConfigError")
    assert.strictEqual(resolver._tag, "ConfigError")
    assert.strictEqual(resolver.message, config.message)
  }))

it.effect("rejects an issuer without the API prefix, an issuer equal to the origin, and a short credential", () =>
  Effect.gen(function*() {
    const credential = "short-secret-value"
    for (
      const overrides of [
        { ENVOYOS_ISSUER: "https://example.org" },
        { ENVOYOS_ORIGIN: "https://api.example.org" },
        { ENVOYOS_CREDENTIAL: credential }
      ]
    ) {
      const error = yield* Effect.flip(installationConfig.parse(settings(overrides)))
      assert.strictEqual(error._tag, "ConfigError")
      assert.notInclude(error.message, credential)
    }
  }))
