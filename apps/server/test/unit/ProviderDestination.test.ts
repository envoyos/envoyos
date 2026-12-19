import { assert, it } from "@effect/vitest"
import { destination } from "@envoyos/integrations/providers/OpenApi"
import { ConfigProvider, Effect } from "effect"

const production = ConfigProvider.layer(ConfigProvider.fromUnknown({ FIXTURES: "false" }))

it.effect("connects to the port in a provider URL and defaults to 443", () =>
  Effect.gen(function*() {
    const custom = yield* destination(new URL("https://93.184.216.34:8443/x"))
    const standard = yield* destination(new URL("https://93.184.216.34/x"))

    assert.deepStrictEqual(custom, { address: "93.184.216.34", port: "8443", local: false })
    assert.deepStrictEqual(standard, { address: "93.184.216.34", port: "443", local: false })
  }).pipe(Effect.provide(production)))
