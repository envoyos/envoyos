import { assert, describe, layer } from "@effect/vitest"
import { InvalidRequest } from "@envoyos/tide-domain/Errors"
import type { ExperimentId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Experiments } from "../../../../src/modules/experiments/Experiments.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const
const ARMS = [{ name: "question", value: "question" }, { name: "statement", value: "statement" }]

layer(TestFeatures)("Experiments", (it) => {
  describe("arms", () => {
    it.effect("balances arms across a cycle's creates: the one that would lead by two names the other arm", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        const account = yield* (yield* Accounts).create(user.id, accountInput("me"))
        const experiment = yield* (yield* Experiments).start(user.id, {
          account: account.id,
          question: "Do question hooks beat statements?",
          variable: "hook",
          arms: ARMS
        }, OWNER)
        const suggestions = yield* Suggestions
        const create = (arm: string) =>
          suggestions.create(
            user.id,
            OWNER,
            {
              account: account.id,
              kind: "post",
              draft: { kind: "post", text: `A ${arm} post` },
              experiment: { id: experiment.id as ExperimentId, arm }
            },
            { dryRun: false }
          ).pipe(Effect.map(() => "created"), Effect.catchTag("InvalidRequest", Effect.succeed))

        const outcomes = [
          yield* create("question"),
          yield* create("question"),
          yield* create("statement"),
          yield* create("statement"),
          yield* create("statement")
        ]
        const { state } = yield* (yield* Experiments).get(user.id, experiment.id)

        assert.deepStrictEqual(outcomes, [
          "created",
          new InvalidRequest({ field: "experiment.arm", problem: "notAllowed", expected: "statement" }),
          "created",
          "created",
          new InvalidRequest({ field: "experiment.arm", problem: "notAllowed", expected: "question" })
        ])
        assert.deepStrictEqual(state.arms.map((arm) => [arm.name, arm.open]), [["question", 1], ["statement", 2]])
      }))
  })
})
