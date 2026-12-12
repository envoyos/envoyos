import { assert, describe, layer } from "@effect/vitest"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as TestClock from "effect/testing/TestClock"
import { Models } from "../../../../src/platform/models/Models.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"

const Verdict = Schema.Struct({ why: Schema.String })
const judge = (subject: string) =>
  LanguageModel.generateObject({
    objectName: "matchJudge",
    schema: Verdict,
    prompt: `<subject id="${subject}">Is this the post?</subject>`
  })
const ask = (to: string) => LanguageModel.streamText({ prompt: to })

// Runs `effect` past every retry's wait.
const pastRetries = Effect.fnUntraced(function*<A, E>(effect: Effect.Effect<A, E>) {
  const fiber = yield* Effect.forkChild(effect)
  yield* TestClock.adjust("10 seconds")
  return yield* Fiber.join(fiber)
})

layer(RecordedModel.layer)("Models", (it) => {
  describe("small", () => {
    it.effect("retries a rate-limited call and answers", () =>
      Effect.gen(function*() {
        yield* (yield* RecordedModel).answer({
          job: "matchJudge",
          subject: "limited",
          value: { why: "Same words" },
          rateLimited: 2
        })

        const response = yield* pastRetries((yield* Models).small(judge("limited")))

        assert.deepStrictEqual(response.value, { why: "Same words" })
      }))

    it.effect("does not retry an invalid request", () =>
      Effect.gen(function*() {
        const recorded = yield* RecordedModel
        yield* recorded.answer({ job: "matchJudge", subject: "invalid", value: {}, invalid: true })

        const error = yield* pastRetries(Effect.flip((yield* Models).small(judge("invalid"))))

        assert.deepStrictEqual(
          [error._tag, (yield* recorded.jobPrompts("matchJudge", "invalid")).length],
          ["AiError", 1]
        )
      }))
  })

  describe("draft", () => {
    it.effect("retries a stream that failed before its first part", () =>
      Effect.gen(function*() {
        yield* (yield* RecordedModel).record({ to: "Limited once", rounds: [[{ text: "Here." }]], rateLimited: 1 })

        const parts = yield* pastRetries(Stream.runCollect((yield* Models).draft(ask("Limited once"))))

        assert.deepStrictEqual(parts.flatMap((part) => part.type === "text-delta" ? [part.delta] : []), ["Here."])
      }))

    it.effect("does not retry a stream that already sent a part", () =>
      Effect.gen(function*() {
        const recorded = yield* RecordedModel
        yield* recorded.record({ to: "Overloaded midway", rounds: [[{ text: "Half" }]], failsAfterParts: true })

        const error = yield* pastRetries(Effect.flip(Stream.runDrain((yield* Models).draft(ask("Overloaded midway")))))

        assert.deepStrictEqual([error._tag, (yield* recorded.prompts("Overloaded midway")).length], ["AiError", 1])
      }))
  })
})

layer(Models.layerOff)("Models without a key", (it) => {
  it.effect("fails every call with ModelsOff", () =>
    Effect.gen(function*() {
      const models = yield* Models

      const errors = yield* Effect.all([
        Effect.flip(models.small(judge("off"))),
        Effect.flip(models.draftOnce(judge("off"))),
        Effect.flip(Stream.runDrain(models.draft(ask("off"))))
      ])

      assert.deepStrictEqual(
        [models.on, ...errors.map((error) => error._tag)],
        [false, "ModelsOff", "ModelsOff", "ModelsOff"]
      )
    }))
})
