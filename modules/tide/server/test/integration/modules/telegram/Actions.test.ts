import { assert, layer } from "@effect/vitest"
import { MemoryId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { TelegramActions } from "../../../../src/modules/telegram/TelegramActions.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("TelegramActions", (it) => {
  it.effect("concurrent taps claim a move exactly once", () =>
    Effect.gen(function*() {
      const actions = yield* TelegramActions
      const { user } = yield* ownerFixture
      const button = yield* actions.button(user.id, {
        _tag: "memoryAccept",
        memoryId: MemoryId.make("memory_01h455vb4pex5vsknk084sn02q")
      }, "Accept")
      const tap = actions.take(user.id, button.value!)
      const results = yield* Effect.all([tap, tap], { concurrency: "unbounded" })
      assert.deepStrictEqual(results.map((result) => result._tag).sort(), ["Action", "Used"])
    }))

  it.effect("only the owner can ask again, until the button expires", () =>
    Effect.gen(function*() {
      const actions = yield* TelegramActions
      const { user } = yield* ownerFixture
      const other = yield* ownerFixture
      const button = yield* actions.button(user.id, { _tag: "briefAsk" }, "Ask")
      const tap = actions.take(user.id, button.value!)

      assert.deepStrictEqual(yield* actions.take(other.user.id, button.value!), { _tag: "Unknown" })
      assert.deepStrictEqual(yield* tap, { _tag: "Action", action: { _tag: "briefAsk" } })
      assert.deepStrictEqual(yield* tap, { _tag: "Action", action: { _tag: "briefAsk" } })
      yield* TestClock.adjust("24 hours")
      assert.deepStrictEqual(yield* tap, { _tag: "Expired" })
    }))
})
