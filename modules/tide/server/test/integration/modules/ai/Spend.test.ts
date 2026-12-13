import { assert, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as TestClock from "effect/testing/TestClock"
import { Spend } from "../../../../src/modules/ai/Spend.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Models } from "../../../../src/platform/models/Models.ts"
import { useBudget } from "../../../fixtures/Budgets.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { testFeatures } from "../../../utils/TestFeatures.ts"

const configured = Layer.effect(
  Models,
  Effect.gen(function*() {
    const defaults = yield* Models
    return Models.of({
      ...defaults,
      current: Effect.succeed({ ...defaults, on: true, drafting: true, draftModel: "writer" })
    })
  })
).pipe(Layer.provide(Models.layerOff))

layer(testFeatures(configured))("Model configuration", (it) => {
  it.effect("reports current profiles even when the startup models were disabled", () => Effect.gen(function*() {
    const { user } = yield* ownerFixture
    const status = yield* (yield* Spend).status(user.id)
    assert.deepStrictEqual([status.drafting, status.classification, status.draftModel], [true, false, "writer"])
    const spend = yield* Spend
    assert.deepStrictEqual(yield* spend.check(user.id, "ask"), { _tag: "Ok" })
    assert.deepStrictEqual(yield* spend.check(user.id, "screenshotRead"), { _tag: "Ok" })
    assert.deepStrictEqual(yield* spend.check(user.id, "askTitle"), { _tag: "Off" })
    yield* (yield* UserSettings).update(user.id, { models: { on: false, off: [] } })
    assert.deepStrictEqual(yield* spend.check(user.id, "ask"), { _tag: "Off" })
  }))

  it.effect("uses the owner's gateway charges and resets the daily limit at midnight UTC", () =>
    Effect.gen(function*() {
      const { user } = yield* ownerFixture
      const other = yield* ownerFixture
      const spend = yield* Spend
      yield* useBudget(user.id)
      assert.deepStrictEqual(yield* spend.check(user.id, "ask"), { _tag: "Stopped", until: "tomorrow" })
      assert.deepStrictEqual((yield* spend.status(other.user.id)).day.spentMicros, 0)
      assert.deepStrictEqual((yield* spend.status(other.user.id)).day.capMicros, null)
      yield* TestClock.adjust("1 day")
      const current = yield* spend.status(user.id)
      assert.deepStrictEqual([current.day.spentMicros, current.month.spentMicros], [0, 3_000_000])
      assert.deepStrictEqual(yield* spend.check(user.id, "ask"), { _tag: "Ok" })
      assert.deepStrictEqual(yield* spend.history(user.id, 2), [
        { day: "1970-01-01", role: "drafting", model: "writer", calls: 1, costMicros: 3_000_000 }
      ])
    }))
})
