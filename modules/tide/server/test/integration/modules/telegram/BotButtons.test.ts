import { assert, layer } from "@effect/vitest"
import type { DeviceId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import * as Chat from "effect/chat/Chat"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Spend } from "../../../../src/modules/ai/Spend.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { People } from "../../../../src/modules/people/People.ts"
import { PeopleStats } from "../../../../src/modules/people/PeopleStats.ts"
import { Posting } from "../../../../src/modules/suggestions/Posting.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { BotInteractionsLive } from "../../../../src/modules/telegram/Bot.ts"
import { TelegramActions } from "../../../../src/modules/telegram/TelegramActions.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { fullPerson } from "../../../fixtures/People.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { botSays, linkedUser, LINKER, scheduledPost } from "../../../fixtures/Telegram.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(BotInteractionsLive.pipe(Layer.provideMerge(TestFeatures)))("Telegram remote", (it) => {
  it.effect("/waiting offers a reply for the person waiting on this account", () =>
    Effect.gen(function*() {
      const { thread, user } = yield* linkedUser
      const chat = yield* ChatTest.ChatTest
      const accounts = yield* Accounts
      yield* accounts.create(user.id, accountInput("me"))
      const me = "100" as XUserId
      const account = yield* accounts.identify(user.id, "me", me)
      const ana = fullPerson({ id: "201" as XUserId, handle: "ana" })
      yield* (yield* People).save(yield* Database, user.id, [{ user: ana, seenAt: yield* DateTime.now }])
      yield* savePosts(user.id, [
        plainPost({
          id: "111" as XPostId,
          authorId: ana.id,
          conversationId: "111" as XPostId,
          replyTo: { postId: "1" as XPostId, userId: me, handle: "me" },
          createdAt: DateTime.makeUnsafe(-86400000)
        })
      ])
      yield* (yield* PeopleStats).refresh(user.id, account!.id)

      const reply = yield* chat.interact(yield* chat.command(thread, "waiting", { userId: LINKER }))

      assert.deepStrictEqual(
        reply._tag === "Respond"
          ? [reply.markdown, reply.actions?.map((button) => button._tag === "Button" ? button.label : null)]
          : null,
        ["**Waiting for an answer**\n\n1. @ana on @me, 1 day", ["1. Reply to @ana"]]
      )
    }))

  it.effect("/memory lets the linked owner accept a proposal", () =>
    Effect.gen(function*() {
      const { thread, user } = yield* linkedUser
      const memory = yield* Memory
      const chat = yield* ChatTest.ChatTest
      const lesson = yield* memory.write(
        user.id,
        { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId },
        { scope: "you", kind: "lesson", text: "Keep it short.", source: "outcome" }
      )
      const reply = yield* chat.interact(yield* chat.command(thread, "memory", { userId: LINKER }))
      assert.strictEqual(reply._tag, "Respond")
      if (reply._tag !== "Respond") return
      const posted = yield* (yield* Chat.Chat).post(thread, reply)

      yield* chat.interact(yield* chat.click(posted.id, "ma", { userId: LINKER }))

      assert.strictEqual((yield* memory.get(user.id, lesson.id)).entry.status, "active")
      assert.strictEqual(
        (yield* chat.messages(thread)).at(-1)?.text,
        "Saved to memory.\n\nNo memory proposals are waiting."
      )
    }))

  it.effect("/spend shows the day's job cost with both caps", () =>
    Effect.gen(function*() {
      const { thread, user } = yield* linkedUser
      const chat = yield* ChatTest.ChatTest
      yield* (yield* Spend).record(user.id, "ask", "claude-sonnet-5-5", {
        inputTokens: 1_000_000,
        outputTokens: 100_000,
        cacheReadTokens: 0,
        cacheWriteTokens: 0
      })

      const reply = yield* chat.interact(yield* chat.command(thread, "spend", { userId: LINKER }))

      assert.deepStrictEqual(
        reply,
        botSays("**AI spend**\n\nToday $3.00 of $8.00. This month $3.00 of $150.00.\n\n- Ask tide: $3.00")
      )
    }))

  it.effect("Yes links an unsure post and a delayed No cannot unpost it", () =>
    Effect.gen(function*() {
      const { thread, user } = yield* linkedUser
      const chat = yield* ChatTest.ChatTest
      const actions = yield* TelegramActions
      const { suggestion } = yield* scheduledPost(user.id, "A new post", DateTime.makeUnsafe(60000))
      yield* (yield* Accounts).identify(user.id, "sample123", "2" as XUserId)
      const postId = "123" as XPostId
      yield* savePosts(user.id, [plainPost({ id: postId, createdAt: yield* DateTime.now })])
      yield* (yield* Posting).markUnsure(user.id, suggestion.id, [{ postId, similarity: 0.8 }])
      const message = yield* (yield* Chat.Chat).post(thread, {
        markdown: "Is this the post?",
        actions: [
          yield* actions.button(user.id, { _tag: "matchYes", suggestionId: suggestion.id, postId }, "Yes"),
          yield* actions.button(user.id, { _tag: "matchNo", suggestionId: suggestion.id, postId }, "No")
        ]
      })
      const no = yield* chat.click(message.id, "mn", { userId: LINKER })

      yield* chat.interact(yield* chat.click(message.id, "my", { userId: LINKER }))
      yield* chat.interact(no)

      const { suggestion: posted } = yield* (yield* Suggestions).get(user.id, suggestion.id)
      assert.deepStrictEqual([posted.status, posted.postedPostId], ["posted", "123"])
    }))

  it.effect("Keep saves an open window's suggestion", () =>
    Effect.gen(function*() {
      const { thread, user } = yield* linkedUser
      const chat = yield* ChatTest.ChatTest
      const suggestions = yield* Suggestions
      const account = yield* (yield* Accounts).create(user.id, accountInput("me"))
      const targetPostId = "456" as XPostId
      yield* savePosts(user.id, [plainPost({ id: targetPostId, createdAt: yield* DateTime.now })])
      const { suggestion } = yield* suggestions.create(
        user.id,
        { kind: "owner" },
        { account: account.id, kind: "reply", targetPostId, draft: { kind: "reply", angle: "What did you learn?" } },
        { dryRun: false }
      )
      const button = yield* (yield* TelegramActions).button(
        user.id,
        { _tag: "windowKeep", suggestionId: suggestion.id },
        "Keep",
        { windowEnds: suggestion.expiresAt }
      )
      const message = yield* (yield* Chat.Chat).post(thread, { markdown: "Reply now", actions: [button] })

      yield* chat.interact(yield* chat.click(message.id, "wk", { userId: LINKER }))

      assert.strictEqual((yield* suggestions.get(user.id, suggestion.id)).suggestion.status, "kept")
    }))
})
