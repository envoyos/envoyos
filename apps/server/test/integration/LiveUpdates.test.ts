import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer } from "effect"

import { LiveUpdates } from "../../src/modules/live/LiveUpdates.ts"

const local = LiveUpdates.layer.pipe(
  Layer.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])
)

it.effect("coalesces revisions and refreshes only the slow browser after overflow", () =>
  Effect.gen(function*() {
    const { publish, subscribe } = yield* LiveUpdates
    const slow = yield* subscribe(() => true)
    const active = yield* subscribe((hint) => hint.app === "alpha")
    const hint = { app: "alpha", resource: "item", id: "record", revision: 3, name: "fixture.item.updated" }
    const event = { ...hint, payload: "private" }

    yield* publish(event)
    yield* publish({ ...event, revision: 1 })
    yield* publish({ ...event, app: "beta" })
    assert.deepStrictEqual(yield* active, { refresh: false, hints: [hint] })

    for (let revision = 4; revision < 80; revision++) {
      yield* publish({ ...event, revision })
      assert.deepStrictEqual(yield* active, { refresh: false, hints: [{ ...hint, revision }] })
    }

    assert.deepStrictEqual(yield* slow, { refresh: true, hints: [] })
    yield* publish(hint)
    assert.deepStrictEqual(yield* slow, { refresh: false, hints: [hint] })
  }).pipe(Effect.provide(local)))
