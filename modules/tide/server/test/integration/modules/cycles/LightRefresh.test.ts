import { assert, describe, layer } from "@effect/vitest"
import type { CycleId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { DEFAULT_AGENT_SETTINGS } from "@envoyos/tide-domain/settings/Settings"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Cycles } from "../../../../src/modules/cycles/Cycles.ts"
import { LightRefresh } from "../../../../src/modules/cycles/LightRefresh.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ANGLE = { angle: "Thank them and ask what broke.", why: "They asked how retries went." }

layer(TestFeatures)("LightRefresh", (it) => {
  // An account of the user's whose post `id` someone answered, unanswered yet.
  const mentioned = Effect.fnUntraced(function*(userId: UserId, handle: string, xUserId: string, id: string) {
    const account = yield* (yield* Accounts).create(userId, accountInput(handle))
    yield* (yield* Accounts).identify(userId, handle, xUserId as XUserId)
    yield* savePosts(userId, [
      plainPost({
        id: id as XPostId,
        authorId: "2" as XUserId,
        text: "How did the retries go?",
        createdAt: DateTime.makeUnsafe(0),
        replyTo: { postId: "1" as XPostId, userId: xUserId as XUserId, handle }
      })
    ])
    return account
  })
  const withFallback = Effect.gen(function*() {
    const { user } = yield* ownerFixture
    yield* (yield* UserSettings).update(user.id, { agent: { ...DEFAULT_AGENT_SETTINGS, fallbackCycle: true } })
    return user
  })

  describe("run", () => {
    it.effect("writes mention replies as a fallback cycle", () =>
      Effect.gen(function*() {
        const user = yield* withFallback
        const account = yield* mentioned(user.id, "sample123", "11", "901")
        yield* (yield* RecordedModel).answer({
          job: "lightRefresh",
          subject: account.id,
          value: { angles: [{ mentionPostId: "901", ...ANGLE }] }
        })

        const written = yield* (yield* LightRefresh).run(user.id)
        const [cycle] = yield* (yield* Cycles).list(user.id, 1)
        const made = yield* (yield* Suggestions).list(user.id, { cycle: cycle?.id as CycleId })

        assert.deepStrictEqual(
          [written, cycle?.trigger, cycle?.client, cycle?.status, cycle?.summary],
          [
            1,
            "fallback",
            "server",
            "finished",
            "A light refresh while the agent's cycle was missed.\n1 mention reply for @sample123."
          ]
        )
        assert.deepStrictEqual(
          made.items.map((each) => ({
            kind: each.kind,
            targetPostId: each.targetPostId,
            draft: each.draft,
            origin: each.origin
          })),
          [{
            kind: "mentionReply",
            targetPostId: "901" as XPostId,
            draft: { kind: "mentionReply", angle: ANGLE.angle },
            origin: { kind: "model", job: "lightRefresh", model: "claude-sonnet-5-5", cycleId: cycle?.id }
          }]
        )
      }))

    it.effect("stops at $0.50 a run", () =>
      Effect.gen(function*() {
        const user = yield* withFallback
        const first = yield* mentioned(user.id, "sample123", "11", "902")
        const second = yield* mentioned(user.id, "tide_dev", "12", "903")
        const recorded = yield* RecordedModel
        // 250,000 tokens in on Sonnet: $0.50 for whichever account goes first.
        yield* recorded.answer(
          {
            job: "lightRefresh",
            subject: first.id,
            value: { angles: [{ mentionPostId: "902", ...ANGLE }] },
            usage: { input: 250_000, output: 30 }
          },
          {
            job: "lightRefresh",
            subject: second.id,
            value: { angles: [{ mentionPostId: "903", ...ANGLE }] },
            usage: { input: 250_000, output: 30 }
          }
        )

        const written = yield* (yield* LightRefresh).run(user.id)
        const asked = (yield* recorded.jobPrompts("lightRefresh", first.id)).length +
          (yield* recorded.jobPrompts("lightRefresh", second.id)).length

        assert.deepStrictEqual([written, asked], [1, 1])
      }))

    it.effect("does nothing with the fallback off", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* mentioned(user.id, "sample123", "11", "904")

        const written = yield* (yield* LightRefresh).run(user.id)
        const cycles = yield* (yield* Cycles).list(user.id, 1)

        assert.deepStrictEqual([written, cycles], [0, []])
      }))
  })
})
