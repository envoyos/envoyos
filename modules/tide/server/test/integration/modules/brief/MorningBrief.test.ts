import { assert, describe, layer } from "@effect/vitest"
import { BriefFacts } from "@envoyos/tide-domain/brief/Brief"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { MorningBrief } from "../../../../src/modules/brief/MorningBrief.ts"
import { Cycles } from "../../../../src/modules/cycles/Cycles.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const
const LAPTOP = "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId
const SAVE = { dryRun: false }
const DAY = "2026-12-11"

layer(TestFeatures)("MorningBrief", (it) => {
  describe("facts", () => {
    it.effect("leaves out sections with nothing to say", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))

        const facts = yield* (yield* MorningBrief).facts(user.id, account.id, DAY)

        assert.deepStrictEqual(
          facts,
          new BriefFacts({ accountId: account.id, day: DAY, sections: [], lastCycle: null })
        )
      }))

    it.effect("counts proposed and kept suggestions as waiting", () =>
      Effect.gen(function*() {
        const suggestions = yield* Suggestions
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const post = (text: string) => ({ account: account.id, kind: "post", draft: { kind: "post", text } }) as const
        yield* suggestions.create(user.id, OWNER, post("Typed errors"), SAVE)
        const kept = yield* suggestions.create(user.id, OWNER, post("Layers in tests"), SAVE)
        yield* suggestions.keep(user.id, OWNER, kept.suggestion.id)
        const skipped = yield* suggestions.create(user.id, OWNER, post("Fibers and you"), SAVE)
        yield* suggestions.skip(user.id, OWNER, skipped.suggestion.id, [], undefined)

        const facts = yield* (yield* MorningBrief).facts(user.id, account.id, DAY)

        assert.deepStrictEqual(facts.sections, [
          { kind: "waiting", title: "Waiting for you", items: [{ text: "2 suggestions to review" }] }
        ])
      }))

    it.effect("carries the last finished cycle's summary", () =>
      Effect.gen(function*() {
        const cycles = yield* Cycles
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const started = yield* cycles.start(user.id, { deviceId: LAPTOP, client: "T3 Code 1.0" }, "manual")
        const finished = yield* cycles.finish(user.id, LAPTOP, started.cycle.id, "Two replies drafted.")

        const facts = yield* (yield* MorningBrief).facts(user.id, account.id, DAY)

        assert.deepStrictEqual(facts.lastCycle, {
          id: started.cycle.id,
          finishedAt: finished.finishedAt!,
          summary: "Two replies drafted."
        })
      }))
  })
})
