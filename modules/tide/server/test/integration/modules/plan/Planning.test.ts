import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Plans } from "../../../../src/modules/plan/Plans.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const

layer(TestFeatures)("Planning", (it) => {
  describe("Plans.week", () => {
    it.effect("two posts scheduled an hour apart today: both on today, warned, the other days gaps", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        // The test clock starts at midnight UTC, inside the default quiet hours.
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        const now = yield* DateTime.now
        for (const [text, hours] of [["First", 1], ["Second", 2]] as const) {
          const made = (yield* lifecycle.create(
            user.id,
            OWNER,
            { account: account.id, kind: "post", draft: { kind: "post", text: text } },
            { dryRun: false }
          )).suggestion
          yield* lifecycle.keep(user.id, OWNER, made.id)
          yield* lifecycle.schedule(user.id, OWNER, made.id, DateTime.addDuration(now, Duration.hours(hours)))
        }

        const week = yield* (yield* Plans).week(user.id, account.id)
        const busy = week.days.filter((day) => day.posts.length > 0)

        assert.strictEqual(week.days.length, 7)
        assert.deepStrictEqual(
          busy.map((day) => day.posts.map((post) => [post.text, post.warnings.map((warning) => warning.rule)])),
          [[
            ["First", ["tooClose"]],
            ["Second", ["tooClose"]]
          ]]
        )
        assert.strictEqual(week.days.filter((day) => day.gap).length, 6)
      }))
  })
})
