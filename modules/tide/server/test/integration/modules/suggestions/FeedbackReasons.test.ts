import { assert, describe, layer } from "@effect/vitest"
import type { AccountId, UserId } from "@envoyos/tide-domain/Ids"
import type { SuggestionEvent } from "@envoyos/tide-domain/suggestions/Events"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { FeedbackReasons } from "../../../../src/modules/suggestions/FeedbackReasons.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const OWNER = { kind: "owner" } as const
const BY = { kind: "model", job: "feedbackReasons", model: "claude-haiku-5-5" } as const

layer(TestFeatures)("FeedbackReasons", (it) => {
  const owner = Effect.gen(function*() {
    const { user } = yield* ownerFixture
    const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
    return { user, account }
  })
  // A post suggested to the account, skipped without a word, and the model's reading of it recorded.
  const skippedSilently = Effect.fnUntraced(
    function*(user: { readonly id: UserId }, account: { readonly id: AccountId }) {
      const suggestions = yield* Suggestions
      const { suggestion } = yield* suggestions.create(
        user.id,
        OWNER,
        {
          account: account.id,
          kind: "post",
          draft: { kind: "post", text: "A very long post about retries that goes on and on and on." }
        },
        { dryRun: false }
      )
      yield* suggestions.skip(user.id, OWNER, suggestion.id, [], undefined)
      const skipped = (yield* suggestions.get(user.id, suggestion.id)).events.at(-1)!
      yield* (yield* RecordedModel).answer({
        job: "feedbackReasons",
        subject: skipped.id,
        value: { reasons: ["tooLong"] }
      })
      return { suggestion, skipped }
    }
  )
  const lastEvent = (events: ReadonlyArray<SuggestionEvent>) => events.at(-1)?.data

  describe("explain", () => {
    it.effect("adds likely reasons to a skip without any", () =>
      Effect.gen(function*() {
        const { user, account } = yield* owner
        const { suggestion } = yield* skippedSilently(user, account)

        const explained = yield* (yield* FeedbackReasons).explain(user.id)
        const events = (yield* (yield* Suggestions).get(user.id, suggestion.id)).events

        assert.deepStrictEqual(
          [explained, lastEvent(events)],
          [1, {
            kind: "skipped",
            reasons: [],
            note: null,
            derived: { by: BY, reasons: ["tooLong"] }
          }]
        )
      }))

    it.effect("adds the changes to an edit", () =>
      Effect.gen(function*() {
        const { user, account } = yield* owner
        const suggestions = yield* Suggestions
        const { suggestion } = yield* suggestions.create(
          user.id,
          OWNER,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Retries are now boring 🎉🎉 #effect" } },
          { dryRun: false }
        )
        yield* suggestions.edit(user.id, OWNER, suggestion.id, { kind: "post", text: "Retries are now boring." })
        const edited = (yield* suggestions.get(user.id, suggestion.id)).events.at(-1)!
        yield* (yield* RecordedModel).answer({
          job: "feedbackReasons",
          subject: edited.id,
          value: { changes: ["removedEmoji", "removedHashtags"] }
        })

        yield* (yield* FeedbackReasons).explain(user.id)
        const data = lastEvent((yield* suggestions.get(user.id, suggestion.id)).events)

        assert.deepStrictEqual(data?.kind === "edited" ? data.derived : undefined, {
          by: BY,
          changes: ["removedEmoji", "removedHashtags"]
        })
      }))

    it.effect("proposes a lesson on the third same reason for an account", () =>
      Effect.gen(function*() {
        const { user, account } = yield* owner
        for (let n = 0; n < 3; n++) yield* skippedSilently(user, account)

        yield* (yield* FeedbackReasons).explain(user.id)
        const lessons = yield* (yield* Memory).list(user.id, { account: account.id, kind: "lesson" })

        assert.deepStrictEqual(lessons.items.map((entry) => [entry.text, entry.status, entry.source]), [
          ["Shorter drafts for this account.", "proposed", "skip"]
        ])
      }))
  })
})
