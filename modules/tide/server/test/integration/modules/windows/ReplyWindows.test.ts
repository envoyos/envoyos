import { assert, describe, layer } from "@effect/vitest"
import type { SuggestionId, UserId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { and, eq } from "drizzle-orm"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Spend } from "../../../../src/modules/ai/Spend.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { People } from "../../../../src/modules/people/People.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { OpenReplyWindow } from "../../../../src/modules/windows/OpenReplyWindow.ts"
import { replyWindows } from "../../../../src/modules/windows/tables.ts"
import { WindowClaims } from "../../../../src/modules/windows/WindowClaims.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { circleEntry } from "../../../fixtures/Memory.ts"
import { fullPerson } from "../../../fixtures/People.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = "100" as XUserId
const CAP = fullPerson({ id: "301" as XUserId, handle: "cap" })
const ANGLES = {
  angles: [
    { angle: "Ask what broke first", text: "What broke first when you moved?", why: "He asks for stories." },
    { angle: "Share our numbers", text: "We cut retries by half.", why: "Concrete beats praise." }
  ]
}

layer(TestFeatures)("ReplyWindows", (it) => {
  // A linked user whose account answers to @me, with @cap in their peers circle and a post of his 5 minutes old,
  // claimed by a parse.
  const fresh = Effect.fnUntraced(function*(postId: string) {
    const { thread, user } = yield* linkedUser
    const accounts = yield* Accounts
    yield* accounts.create(user.id, accountInput("me"))
    const account = (yield* accounts.identify(user.id, "me", ME))!
    const now = yield* DateTime.now
    yield* (yield* People).save(yield* Database, user.id, [{ user: CAP, seenAt: now }])
    yield* (yield* Memory).write(user.id, { kind: "owner" }, circleEntry(CAP.id, "peers"))
    const post = plainPost({
      id: postId as XPostId,
      authorId: CAP.id,
      conversationId: postId as XPostId,
      text: "Moved our retries to typed errors.",
      createdAt: DateTime.subtract(now, { minutes: 5 })
    })
    yield* savePosts(user.id, [post])
    return { user, thread, account, post }
  })
  const rowOf = Effect.fnUntraced(function*(userId: UserId, postId: string) {
    const [row] = yield* (yield* Database).select().from(replyWindows).where(
      and(eq(replyWindows.userId, userId as `user_${string}`), eq(replyWindows.postId, postId))
    )
    return row
  })

  describe("open", () => {
    it.effect("pings once for a fresh circle post worth a reply: a now reply from windowDraft and Open in X", () =>
      Effect.gen(function*() {
        const { account, post, thread, user } = yield* fresh("701")
        yield* (yield* RecordedModel).answer(
          { job: "windowTriage", subject: post.id, value: { worth: true, why: "He asked a real question." } },
          { job: "windowDraft", subject: post.id, value: ANGLES }
        )

        const claimed = yield* (yield* WindowClaims).consider(user.id, [post])
        yield* OpenReplyWindow.execute({ userId: user.id, accountId: account.id, postId: post.id })
        const again = yield* (yield* WindowClaims).consider(user.id, [post])
        const row = yield* rowOf(user.id, post.id)
        const { suggestion } = yield* (yield* Suggestions).get(user.id, row!.suggestionId as SuggestionId)
        const chat = yield* ChatTest.ChatTest
        const messages = yield* chat.messages(thread)
        const buttons = yield* Effect.forEach(["wa", "wk", "ws"], (id) => chat.click(messages[0]!.id, id))

        assert.deepStrictEqual(
          {
            buttons: buttons.map((button) => button.id),
            claimed,
            again,
            decision: row?.decision,
            kind: suggestion.kind,
            priority: suggestion.priority,
            draft: suggestion.draft,
            origin: suggestion.origin,
            messages: messages.map((message) => message.text)
          },
          {
            buttons: ["wa", "wk", "ws"],
            claimed: 1,
            again: 0,
            decision: "ping",
            kind: "reply",
            priority: "now",
            draft: { kind: "reply", angle: "Ask what broke first", text: "What broke first when you moved?" },
            origin: { kind: "model", job: "windowDraft", model: "claude-sonnet-5-5" },
            messages: [
              "**@cap posted, worth a reply from @me**\n\n> Moved our retries to typed errors.\n\n" +
              "Angle: Ask what broke first\n\nCloses in 1 h 55 min."
            ]
          }
        )
      }))

    it.effect("records skip with Haiku's reason when not worth it, and drafts nothing", () =>
      Effect.gen(function*() {
        const { account, post, user } = yield* fresh("702")
        yield* (yield* RecordedModel).answer({
          job: "windowTriage",
          subject: post.id,
          value: { worth: false, why: "Small talk." }
        })

        yield* (yield* WindowClaims).consider(user.id, [post])
        yield* OpenReplyWindow.execute({ userId: user.id, accountId: account.id, postId: post.id })
        const row = yield* rowOf(user.id, post.id)

        assert.deepStrictEqual(
          [row?.decision, row?.reason, yield* (yield* RecordedModel).jobPrompts("windowDraft", post.id)],
          ["skip", "Small talk.", []]
        )
      }))

    // Opens the window after `arrange`: its decision and reason, and whether Haiku was asked.
    const stopped = Effect.fnUntraced(function*(
      postId: string,
      arrange: (userId: UserId) => Effect.Effect<unknown, unknown, UserSettings | Spend>
    ) {
      const { account, post, user } = yield* fresh(postId)
      yield* arrange(user.id)
      yield* (yield* WindowClaims).consider(user.id, [post])
      yield* OpenReplyWindow.execute({ userId: user.id, accountId: account.id, postId: post.id })
      const row = yield* rowOf(user.id, post.id)
      return [row?.decision, row?.reason, (yield* (yield* RecordedModel).jobPrompts("windowTriage", post.id)).length]
    })

    it.effect("records quiet during quiet hours without calling a model", () =>
      Effect.gen(function*() {
        const outcome = yield* stopped("711", (userId) =>
          Effect.gen(function*() {
            yield* (yield* UserSettings).update(userId, { quietHours: { from: "00:00", to: "23:59" } })
          }))

        assert.deepStrictEqual(outcome, ["quiet", "quietHours", 0])
      }))

    it.effect("records over_cap past pings.perDay without calling a model", () =>
      Effect.gen(function*() {
        const outcome = yield* stopped("712", (userId) =>
          Effect.gen(function*() {
            const settings = yield* UserSettings
            const { notifications } = yield* settings.get(userId)
            yield* settings.update(userId, { notifications: { ...notifications, pings: { perDay: 0, on: true } } })
          }))

        assert.deepStrictEqual(outcome, ["over_cap", "pingsCap", 0])
      }))

    it.effect("records over_cap when the budget is spent, without calling a model", () =>
      Effect.gen(function*() {
        const outcome = yield* stopped("713", (userId) =>
          Effect.gen(function*() {
            yield* (yield* UserSettings).update(userId, { spend: { dayUsd: 1, monthUsd: 150 } })
            yield* (yield* Spend).record(userId, "ask", "claude-sonnet-5-5", {
              inputTokens: 500_000,
              outputTokens: 0,
              cacheReadTokens: 0,
              cacheWriteTokens: 0
            })
          }))

        assert.deepStrictEqual(outcome, ["over_cap", "budget", 0])
      }))
  })
})
