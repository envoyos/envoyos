/**
 * Integration settings fail at startup, naming the key, instead of at first use.
 */
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"

import { IntegrationsConfig } from "../src/IntegrationsConfig.ts"

const load = (settings: Record<string, string>) =>
  Effect.gen(function*() {
    return yield* IntegrationsConfig
  }).pipe(
    Effect.provide(
      IntegrationsConfig.layer.pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(settings))))
    )
  )

it.effect("refuses malformed OpenAPI OAuth clients when the layer builds", () =>
  Effect.gen(function*() {
    const failure = yield* Effect.flip(load({ OPENAPI_OAUTH_CLIENTS: "{not json" }))

    assert.include(String(failure), "OPENAPI_OAUTH_CLIENTS")
  }))
