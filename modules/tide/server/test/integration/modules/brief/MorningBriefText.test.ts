import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { MorningBrief } from "../../../../src/modules/brief/MorningBrief.ts"
import { MorningBriefText } from "../../../../src/modules/brief/MorningBriefText.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Models } from "../../../../src/platform/models/Models.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { TestFeatures, testFeatures } from "../../../utils/TestFeatures.ts"

// The digest at 07:30 in Kolkata (UTC+05:30) is 02:00 UTC: the text is due from 01:30 UTC.
const DUE = "90 minutes"

// A user in Kolkata, digest at the default 07:30, with one account.
const kolkata = Effect.gen(function*() {
  const { user } = yield* ownerFixture
  yield* (yield* UserSettings).update(user.id, { timeZone: "Asia/Kolkata" })
  const account = yield* (yield* Accounts).create(user.id, accountInput("envoy1084"))
  return { user, account }
})

layer(TestFeatures)("MorningBriefText", (it) => {
  describe("write", () => {
    it.effect("writes the day's text 30 minutes before the brief time", () =>
      Effect.gen(function*() {
        const { user } = yield* kolkata
        const text = yield* MorningBriefText
        yield* (yield* RecordedModel).answer({
          job: "morningBrief",
          subject: `${user.id}:1970-01-01`,
          value: { text: "@envoy1084 had a quiet night." }
        })

        yield* TestClock.adjust("89 minutes")
        const early = yield* text.write(user.id)
        yield* TestClock.adjust("1 minute")
        const due = yield* text.write(user.id)

        assert.deepStrictEqual([early, due], [false, true])
      }))

    it.effect("writes it once a day, paid once, and the brief answers it", () =>
      Effect.gen(function*() {
        const { account, user } = yield* kolkata
        const text = yield* MorningBriefText
        const recorded = yield* RecordedModel
        const subject = `${user.id}:1970-01-01`
        yield* recorded.answer({ job: "morningBrief", subject, value: { text: "@envoy1084 had a quiet night." } })
        yield* TestClock.adjust(DUE)
        yield* text.write(user.id)
        yield* recorded.answer({ job: "morningBrief", subject, value: { text: "Another brief." } })
        yield* TestClock.adjust("15 minutes")

        const again = yield* text.write(user.id)
        const facts = yield* (yield* MorningBrief).facts(user.id, account.id)
        const asked = yield* recorded.jobPrompts("morningBrief", subject)

        assert.deepStrictEqual([again, asked.length, facts.text], [false, 1, "@envoy1084 had a quiet night."])
      }))
  })
})

layer(testFeatures(Models.layerOff))("MorningBriefText without a key", (it) => {
  it.effect("leaves text null when the models are off", () =>
    Effect.gen(function*() {
      const { account, user } = yield* kolkata
      yield* TestClock.adjust(DUE)

      const wrote = yield* (yield* MorningBriefText).write(user.id)
      const facts = yield* (yield* MorningBrief).facts(user.id, account.id)

      assert.deepStrictEqual([wrote, facts.text], [false, null])
    }))
})
