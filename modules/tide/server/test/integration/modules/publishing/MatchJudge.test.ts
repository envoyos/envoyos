import { assert, describe, layer } from "@effect/vitest"
import type { SuggestionId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Spend } from "../../../../src/modules/ai/Spend.ts"
import { JudgeMatch } from "../../../../src/modules/publishing/MatchJudge.ts"
import { Publishing } from "../../../../src/modules/publishing/Publishing.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { MatchAsk } from "../../../../src/modules/telegram/Matches.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { responseRecord } from "../../../fixtures/Captures.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { ingest, savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { id: "1257435621771141120", handle: "envoy1084" }
const OWNER = { kind: "owner" } as const
// Half rewritten: matching on text alone is unsure.
const DRAFT = "Typed errors made our retries boring and very calm"
const POSTED = plainPost({
  id: "601" as XPostId,
  authorId: ME.id as XUserId,
  text: "Typed errors made our retries boring and quite calm",
  displayRange: [0, 51],
  conversationId: "601" as XPostId,
  createdAt: DateTime.makeUnsafe(3_600_000)
})

layer(TestFeatures)("MatchJudge", (it) => {
  // A kept post the owner's capture shows half rewritten: an unsure match, judged by the model.
  const unsure = Effect.gen(function*() {
    const { thread, user } = yield* linkedUser
    yield* savePosts(user.id, [POSTED])
    const account = yield* (yield* Accounts).create(user.id, accountInput(ME.handle))
    yield* ingest(user.id, [responseRecord("CreateTweet", { viewer: ME })])
    const suggestions = yield* Suggestions
    const { suggestion } = yield* suggestions.create(
      user.id,
      OWNER,
      { account: account.id, kind: "post", draft: { kind: "post", text: DRAFT } },
      { dryRun: false }
    )
    yield* suggestions.keep(user.id, OWNER, suggestion.id)
    return { thread, user, suggestion }
  })
  const judged = Effect.fnUntraced(function*(userId: UserId, suggestionId: SuggestionId) {
    yield* (yield* Publishing).posted(userId, [POSTED])
    yield* JudgeMatch.execute({ userId, suggestionId, candidates: POSTED.id })
    return (yield* (yield* Suggestions).get(userId, suggestionId)).suggestion
  })

  describe("judge", () => {
    it.effect("confirms a match it is sure of, as posted by the model", () =>
      Effect.gen(function*() {
        const { user, suggestion } = yield* unsure
        yield* (yield* RecordedModel).answer({
          job: "matchJudge",
          subject: suggestion.id,
          value: { postId: POSTED.id, confidence: 0.9, why: "The same point, two words changed." }
        })

        const after = yield* judged(user.id, suggestion.id)
        const events = (yield* (yield* Suggestions).get(user.id, suggestion.id)).events

        assert.deepStrictEqual(
          [after.status, after.postedPostId, after.match?.confidence, events.at(-1)?.by],
          ["posted", POSTED.id, "sure", { kind: "model", job: "matchJudge", model: "claude-haiku-5-5" }]
        )
      }))

    it.effect("leaves a match it isn't sure of for the owner", () =>
      Effect.gen(function*() {
        const { thread, user, suggestion } = yield* unsure
        yield* (yield* RecordedModel).answer({
          job: "matchJudge",
          subject: suggestion.id,
          value: { postId: POSTED.id, confidence: 0.6, why: "Close, but the ending differs." }
        })

        const after = yield* judged(user.id, suggestion.id)

        const chat = yield* ChatTest.ChatTest
        const messages = yield* chat.messages(thread)
        yield* (yield* MatchAsk).send(user.id, suggestion.id)
        assert.deepStrictEqual(
          [after.status, after.match?.confidence, messages.length, (yield* chat.messages(thread)).length],
          ["kept", "unsure", 1, 1]
        )
        assert.strictEqual((yield* chat.click(messages[0]!.id, "my")).id, "my")
        assert.strictEqual((yield* chat.click(messages[0]!.id, "mn")).id, "mn")
      }))

    it.effect("past the day's cap: no call, the match left for the owner", () =>
      Effect.gen(function*() {
        const { user, suggestion } = yield* unsure
        yield* (yield* UserSettings).update(user.id, { spend: { dayUsd: 1, monthUsd: 150 } })
        yield* (yield* Spend).record(user.id, "ask", "claude-sonnet-5-5", {
          inputTokens: 500_000,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0
        })

        const after = yield* judged(user.id, suggestion.id)

        assert.deepStrictEqual(
          [after.match?.confidence, yield* (yield* RecordedModel).jobPrompts("matchJudge", suggestion.id)],
          ["unsure", []]
        )
      }))
  })
})
