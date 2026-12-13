import { assert, describe, layer } from "@effect/vitest"
import type { UserId, XUserId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { People } from "../../../../src/modules/people/People.ts"
import { PersonSummaries } from "../../../../src/modules/people/PersonSummaries.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { circleEntry } from "../../../fixtures/Memory.ts"
import { fullPerson } from "../../../fixtures/People.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const PERSON = "7" as XUserId
const BY = { kind: "model", job: "personSummary", model: "claude-haiku-5-5" } as const

layer(TestFeatures)("PersonSummaries", (it) => {
  // @someone in the owner's close circle, their profile captured.
  const circled = Effect.gen(function*() {
    const { user } = yield* ownerFixture
    yield* (yield* Accounts).create(user.id, accountInput("sample123"))
    yield* (yield* Memory).write(user.id, { kind: "owner" }, circleEntry(PERSON, "close"))
    yield* (yield* People).save(yield* Database, user.id, [{ user: fullPerson(), seenAt: yield* DateTime.now }])
    return user
  })
  const proposals = Effect.fnUntraced(function*(userId: UserId) {
    const page = yield* (yield* Memory).list(userId, { person: PERSON, kind: "fact", statuses: ["proposed"] })
    return page.items.map((entry) => ({
      text: entry.text,
      author: entry.author,
      evidence: entry.evidence,
      supersedes: entry.supersedes
    }))
  })

  describe("run", () => {
    it.effect("proposes who they are for people in a circle, marked as from text on X", () =>
      Effect.gen(function*() {
        const user = yield* circled
        yield* (yield* RecordedModel).answer({
          job: "personSummary",
          subject: PERSON,
          value: { people: [{ xUserId: PERSON, text: "A builder in Pune who posts about tools." }] }
        })

        const proposed = yield* (yield* PersonSummaries).run(user.id)

        assert.deepStrictEqual(
          [proposed, yield* proposals(user.id)],
          [1, [{
            text: "A builder in Pune who posts about tools.",
            author: BY,
            evidence: [{ type: "stat", id: "personSummary:1970-01-01", untrusted: true }],
            supersedes: null
          }]]
        )
      }))

    it.effect("supersedes last week's proposal", () =>
      Effect.gen(function*() {
        const user = yield* circled
        const recorded = yield* RecordedModel
        const summaries = yield* PersonSummaries
        yield* recorded.answer({
          job: "personSummary",
          subject: PERSON,
          value: { people: [{ xUserId: PERSON, text: "A builder in Pune." }] }
        })
        yield* summaries.run(user.id)
        const [last] = (yield* (yield* Memory).list(user.id, { person: PERSON, statuses: ["proposed"] })).items
        yield* TestClock.adjust("7 days")
        yield* recorded.answer({
          job: "personSummary",
          subject: PERSON,
          value: { people: [{ xUserId: PERSON, text: "A builder in Pune who posts about tools." }] }
        })

        yield* summaries.run(user.id)

        assert.deepStrictEqual(yield* proposals(user.id), [{
          text: "A builder in Pune who posts about tools.",
          author: BY,
          evidence: [{ type: "stat", id: "personSummary:1970-01-08", untrusted: true }],
          supersedes: last!.id
        }])
      }))
  })
})
