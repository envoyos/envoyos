import { assert, describe, layer } from "@effect/vitest"
import * as ChatTest from "effect/chat/ChatTest"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Spend } from "../../../../src/modules/ai/Spend.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// A Sonnet call of 1,000 tokens in and 100 out: $0.003.
const CALL = { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 0, cacheWriteTokens: 0 }
// A Sonnet call of $3.
const BIG = { inputTokens: 1_000_000, outputTokens: 100_000, cacheReadTokens: 0, cacheWriteTokens: 0 }

layer(TestFeatures)("Spend", (it) => {
  describe("record", () => {
    it.effect("adds each call to its day's row by job and model", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user } = yield* ownerFixture

        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", CALL)
        const totals = yield* spend.record(user.id, "ask", "claude-sonnet-5-5", CALL)
        yield* spend.record(user.id, "askTitle", "claude-haiku-5-5", CALL)

        assert.deepStrictEqual(
          [totals, yield* spend.history(user.id, 30)],
          [{ day: 6000, month: 6000 }, [
            { day: "1970-01-01", job: "ask", model: "claude-sonnet-5-5", calls: 2, costMicros: 6000 },
            { day: "1970-01-01", job: "askTitle", model: "claude-haiku-5-5", calls: 1, costMicros: 150 }
          ]]
        )
      }))

    it.effect("sums the month from its days", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user } = yield* ownerFixture
        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", CALL)
        yield* TestClock.adjust("1 day")

        const totals = yield* spend.record(user.id, "ask", "claude-sonnet-5-5", CALL)

        assert.deepStrictEqual(totals, { day: 3000, month: 6000 })
      }))

    it.effect("notifies once when the day's cap is crossed", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user, thread } = yield* linkedUser
        yield* (yield* UserSettings).update(user.id, { spend: { dayUsd: 5, monthUsd: 150 } })

        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", BIG)
        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", BIG)
        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", BIG)

        assert.deepStrictEqual((yield* (yield* ChatTest.ChatTest).messages(thread)).map((message) => message.text), [
          "tide's models used today's budget ($5). They pause until midnight UTC. Ask and matching come back then; " +
          "everything else in tide works."
        ])
      }))

    it.effect("never counts another user's spend", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user } = yield* ownerFixture
        const { user: other } = yield* ownerFixture
        yield* spend.record(other.id, "ask", "claude-sonnet-5-5", BIG)

        const totals = yield* spend.record(user.id, "ask", "claude-sonnet-5-5", CALL)

        assert.deepStrictEqual([totals, (yield* spend.history(user.id, 30)).length], [{ day: 3000, month: 3000 }, 1])
      }))
  })

  describe("check", () => {
    it.effect("stops an owner-facing job once the user's day cap is spent", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { spend: { dayUsd: 3, monthUsd: 150 } })
        const before = yield* spend.check(user.id, "ask")

        yield* spend.record(user.id, "ask", "claude-sonnet-5-5", BIG)

        assert.deepStrictEqual(
          [before, yield* spend.check(user.id, "ask")],
          [{ _tag: "Ok" }, { _tag: "Stopped", until: "tomorrow" }]
        )
      }))

    it.effect("is Off for a job the user switched off", () =>
      Effect.gen(function*() {
        const spend = yield* Spend
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { models: { on: true, off: ["tagger"] } })

        assert.deepStrictEqual(
          [yield* spend.check(user.id, "tagger"), yield* spend.check(user.id, "ask")],
          [{ _tag: "Off" }, { _tag: "Ok" }]
        )
      }))
  })
})
