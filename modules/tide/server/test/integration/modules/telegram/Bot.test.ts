import { assert, describe, layer } from "@effect/vitest"
import {
  CODE_REFUSED,
  HELP as SYSTEM_HELP,
  LINKED,
  NOT_LINKED,
  PRIVATE_ONLY,
  UNLINKED
} from "@envoyos/notifications/Bot"
import type { DeviceId } from "@envoyos/tide-domain/Ids"
import { PAUSE_HOW } from "@envoyos/tide-domain/notifications/Messages"
import { HELP, SEND_A_PHOTO } from "@envoyos/tide-domain/telegram/Messages"
import * as Chat from "effect/chat/Chat"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Conversations } from "../../../../src/modules/ask/Conversations.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { Reminders } from "../../../../src/modules/reminders/Reminders.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { BotInteractionsLive } from "../../../../src/modules/telegram/Bot.ts"
import { ChatHandlerLive } from "../../../../src/modules/telegram/Chat.ts"
import { TelegramActions } from "../../../../src/modules/telegram/TelegramActions.ts"
import { TelegramLinks } from "../../../../src/modules/telegram/TelegramLinks.ts"
import { botSays, directThread, linkedUser, LINKER, scheduledPost } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"
import { IMAGE } from "../../../utils/TestHttp.ts"

const MINUTE = 60_000
const HOUR = 60 * MINUTE

layer(Layer.mergeAll(BotInteractionsLive, ChatHandlerLive).pipe(Layer.provideMerge(TestFeatures)))("Bot", (it) => {
  describe("/start", () => {
    it.effect("a valid code in a private chat: linked, and the bot says so", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const chat = yield* ChatTest.ChatTest
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const code = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        const reply = yield* chat.interact(yield* chat.command(thread, "start", { text: code, userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(LINKED))
        assert.deepStrictEqual([
          (yield* links.ofChat(thread.id))?.userId,
          (yield* links.ofChat(thread.id))?.telegramUserId
        ], [
          user.id,
          LINKER
        ])
      }))

    it.effect("a code that is not valid: the bot says it ran out, and nothing is linked", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const thread = yield* directThread

        const reply = yield* chat.interact(yield* chat.command(thread, "start", { text: "not-a-code", userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(CODE_REFUSED))
        assert.strictEqual(yield* (yield* TelegramLinks).ofChat(thread.id), undefined)
      }))

    it.effect("a valid code in a group: private only, and the code is still good", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const chat = yield* ChatTest.ChatTest
        const { user } = yield* ownerFixture
        const group = yield* chat.makeThread()
        const code = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        const reply = yield* chat.interact(yield* chat.command(group, "start", { text: code, userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(PRIVATE_ONLY))
        assert.strictEqual(yield* links.ofUser(user.id), undefined)
      }))

    it.effect("no code from a chat that is not linked: how to link one", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const thread = yield* directThread

        const reply = yield* chat.interact(yield* chat.command(thread, "start", { userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(NOT_LINKED))
      }))
  })

  describe("/tide", () => {
    it.effect("a chat that is not linked: how to link one", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const thread = yield* directThread

        const reply = yield* chat.interact(yield* chat.command(thread, "tide", { userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(NOT_LINKED))
      }))

    it.effect("someone other than the person who linked the chat: how to link one", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread } = yield* linkedUser

        const reply = yield* chat.interact(yield* chat.command(thread, "tide", { userId: "99" }))

        assert.deepStrictEqual(reply, botSays(NOT_LINKED))
      }))

    it.effect("a scheduled post counts toward the account's open suggestions", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))

        const reply = yield* chat.interact(yield* chat.command(thread, "tide", { userId: LINKER }))

        assert.strictEqual(
          reply._tag === "Respond" ? reply.markdown : null,
          "**Home**\n\n**@sample123**: 1 suggestion open, 0 waiting, 0 reply windows open."
        )
      }))
  })

  it.effect("the shared brief shows the linked owner's inbox and Tide accounts", () => Effect.gen(function*() {
    const chat = yield* ChatTest.ChatTest
    const { thread, user } = yield* linkedUser
    yield* scheduledPost(user.id, "New release", DateTime.makeUnsafe(MINUTE))
    const result = yield* chat.interact(yield* chat.command(thread, "brief", { userId: LINKER }))
    const text = result._tag === "Respond" ? result.markdown : ""
    assert.include(text, "**Inbox**")
    assert.include(text, "**Tide**")
    assert.include(text, "@sample123")
    assert.deepStrictEqual(
      yield* chat.interact(yield* chat.command(thread, "brief", { userId: "99" })),
      botSays(NOT_LINKED)
    )
  }))
  describe("/pause", () => {
    it.effect("2h: alerts and reminders paused until then, on the user's clock", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser

        const reply = yield* chat.interact(yield* chat.command(thread, "pause", { text: "2h", userId: LINKER }))
        const { notifications } = yield* (yield* UserSettings).get(user.id)

        assert.deepStrictEqual(
          reply,
          botSays("Paused until 02:00. Reminders wait until then too. Send /pause off to resume sooner.")
        )
        assert.deepStrictEqual(notifications.pausedUntil, DateTime.makeUnsafe(2 * HOUR))
      }))

    it.effect("off after a pause: resumed", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* chat.interact(yield* chat.command(thread, "pause", { text: "2h", userId: LINKER }))

        const reply = yield* chat.interact(yield* chat.command(thread, "pause", { text: "off", userId: LINKER }))
        const { notifications } = yield* (yield* UserSettings).get(user.id)

        assert.deepStrictEqual(reply, botSays("Resumed. Alerts are on again."))
        assert.strictEqual(notifications.pausedUntil, null)
      }))

    it.effect("something that is not a length of time: how to say it, and no pause", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser

        const reply = yield* chat.interact(yield* chat.command(thread, "pause", { text: "soon", userId: LINKER }))
        const { notifications } = yield* (yield* UserSettings).get(user.id)

        assert.deepStrictEqual(reply, botSays(PAUSE_HOW))
        assert.strictEqual(notifications.pausedUntil, null)
      }))
  })

  describe("/unlink and /help", () => {
    it.effect("/unlink: the chat is unlinked", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const links = yield* TelegramLinks
        const { thread, user } = yield* linkedUser

        const reply = yield* chat.interact(yield* chat.command(thread, "unlink", { userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(UNLINKED))
        assert.strictEqual(yield* links.view(user.id), null)
      }))

    it.effect("/help in a linked chat: what the bot can do", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread } = yield* linkedUser

        const reply = yield* chat.interact(yield* chat.command(thread, "help", { userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(SYSTEM_HELP + "\n\n" + HELP))
      }))

    it.effect("/help in a chat that is not linked: how to link one", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const thread = yield* directThread

        const reply = yield* chat.interact(yield* chat.command(thread, "help", { userId: LINKER }))

        assert.deepStrictEqual(reply, botSays(NOT_LINKED))
      }))
  })

  describe("plain messages", () => {
    it.effect("typed in a chat that is not linked: how to link one", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const thread = yield* directThread

        yield* chat.deliver(yield* chat.userPosts(thread, { text: "hello", authorId: LINKER }))
        const said = (yield* chat.messages(thread)).filter((message) => message.author.isSelf)

        assert.deepStrictEqual(said.map((message) => message.text), [NOT_LINKED])
      }))

    it.effect("a follow-up continues the conversation until /ask clears it", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const links = yield* TelegramLinks
        yield* (yield* RecordedModel).record(
          { to: "hello", rounds: [[{ text: "Hi." }]] },
          { to: "more", rounds: [[{ text: "Again." }]] }
        )

        yield* chat.deliver(yield* chat.userPosts(thread, { text: "hello", authorId: LINKER }))
        const first = (yield* links.ofUser(user.id))?.conversationId
        yield* chat.deliver(yield* chat.userPosts(thread, { text: "more", authorId: LINKER }))
        const second = (yield* links.ofUser(user.id))?.conversationId
        yield* chat.interact(yield* chat.command(thread, "ask", { userId: LINKER }))

        assert.isString(first)
        assert.strictEqual(second, first)
        assert.strictEqual((yield* links.ofUser(user.id))?.conversationId, null)
        assert.deepStrictEqual(
          (yield* chat.messages(thread)).filter((message) => message.author.isSelf).map((message) => message.text),
          ["Hi.", "Again."]
        )
      }))

    it.effect("a shared link to an unseen post asks for a screenshot", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread } = yield* linkedUser

        yield* chat.deliver(
          yield* chat.userPosts(thread, { text: "Reply to https://x.com/ivy/status/1823?s=20", authorId: LINKER })
        )

        assert.strictEqual(
          (yield* chat.messages(thread)).at(-1)?.text,
          "I haven't seen this post yet. Send a screenshot or paste its text."
        )
      }))

    it.effect("a photo starts a conversation about a private screenshot even with the models off", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const settings = yield* UserSettings
        yield* settings.update(user.id, { models: { ...(yield* settings.get(user.id)).models, on: false } })

        yield* chat.deliver(
          yield* chat.userPosts(thread, {
            text: "",
            authorId: LINKER,
            files: [{ name: "shot.png", contentType: "image/png", content: IMAGE }]
          })
        )

        const { items } = yield* (yield* Conversations).list(user.id, {})
        assert.deepStrictEqual(items.map((item) => [item.surface, item.subject?._tag]), [["telegram", "Screenshot"]])
      }))

    it.effect("a file with a forged photo type never starts a conversation", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser

        yield* chat.deliver(
          yield* chat.userPosts(thread, {
            text: "",
            authorId: LINKER,
            files: [{ name: "shot.png", contentType: "image/png", content: new Uint8Array([1, 2]) }]
          })
        )

        assert.strictEqual((yield* chat.messages(thread)).at(-1)?.text, SEND_A_PHOTO)
        assert.deepStrictEqual((yield* (yield* Conversations).list(user.id, {})).items, [])
      }))

    it.effect("Use on an angle keeps the text on the only account and opens no post itself", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* (yield* RecordedModel).record({
          to: "Ideas?",
          rounds: [
            [{
              call: "angles_show",
              params: { angles: [{ kind: "post", text: "Ship one change.", why: "Clear." }] }
            }],
            [{ text: "Try this." }]
          ]
        })

        yield* chat.deliver(yield* chat.userPosts(thread, { text: "Ideas?", authorId: LINKER }))
        const card = (yield* chat.messages(thread)).at(-1)!
        yield* chat.interact(yield* chat.click(card.id, "au", { userId: LINKER }))

        const { items } = yield* (yield* Suggestions).list(user.id, { statuses: ["kept"] })
        assert.deepStrictEqual(items.map((item) => item.draft), [{ kind: "post", text: "Ship one change." }])
        assert.strictEqual(
          (yield* chat.messages(thread)).at(-1)?.text,
          "Kept. Open it in X when you're ready, and tide closes it when it sees the post."
        )
      }))
  })

  it.effect("Undo on a promotion returns the lesson to proposals and a second tap changes nothing", () =>
    Effect.gen(function*() {
      const chat = yield* ChatTest.ChatTest
      const { thread, user } = yield* linkedUser
      const memory = yield* Memory
      const lesson = yield* memory.write(
        user.id,
        { kind: "cycle", deviceId: "device_01m9d3xr80f8dr5gymwqvafe69" as DeviceId },
        { scope: "you", kind: "lesson", text: "A test lesson.", source: "outcome" }
      )
      yield* memory.promote(user.id, { kind: "owner" }, lesson.id)
      const button = yield* (yield* TelegramActions).button(user.id, {
        _tag: "learnedUndo",
        memoryId: lesson.id,
        was: "promoted"
      }, "Undo")
      const sent = yield* (yield* Chat.Chat).post(thread, { markdown: "Learned", actions: [button] })
      const click = yield* chat.click(sent.id, "lu", { userId: LINKER })
      yield* chat.interact(click)
      yield* chat.interact(click)

      const { entry, events } = yield* memory.get(user.id, lesson.id)
      assert.deepStrictEqual(
        [entry.status, events.map((item) => item.data.kind)],
        ["proposed", [
          "created",
          "promoted",
          "demoted"
        ]]
      )
      assert.strictEqual((yield* chat.messages(thread)).at(-1)?.text, "Already done.")
    }))

  describe("the buttons of a reminder", () => {
    it.effect("Posted: the suggestion posted by the owner, the message says so, and its buttons are gone", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const reminders = yield* Reminders
        const { thread, user } = yield* linkedUser
        const { reminder, suggestion } = yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* reminders.deliver(user.id, reminder.id)
        const [message] = yield* chat.messages(thread)

        yield* chat.interact(yield* chat.click(message!.id, "rp", { userId: LINKER }))
        const [edited] = yield* chat.messages(thread)
        const posted = (yield* (yield* Suggestions).get(user.id, suggestion.id)).suggestion

        assert.deepStrictEqual(
          [posted.status, posted.postedPostId, posted.match],
          ["posted", null, {
            by: "owner",
            similarity: null,
            confidence: "sure"
          }]
        )
        assert.strictEqual(
          edited!.text,
          "**Time to post on @sample123** (00:01), a post.\n\n> Typed errors\n\n" +
            "_Marked as posted. tide links it to your post when the extension sees it._"
        )
        assert.isTrue(
          yield* Effect.flip(chat.click(message!.id, "rp", { userId: LINKER })).pipe(
            Effect.map((error) => error._tag === "NoSuchElement")
          )
        )
      }))

    it.effect("+1h: the reminder moves to an hour from now, and the message says when", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const reminders = yield* Reminders
        const { thread, user } = yield* linkedUser
        const { reminder, suggestion } = yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* reminders.deliver(user.id, reminder.id)
        const [message] = yield* chat.messages(thread)

        yield* chat.interact(yield* chat.click(message!.id, "rl", { userId: LINKER }))
        const [edited] = yield* chat.messages(thread)
        const all = yield* reminders.ofSuggestion(user.id, suggestion.id)

        assert.strictEqual(
          edited!.text,
          "**Time to post on @sample123** (00:01), a post.\n\n> Typed errors\n\n_Moved to 01:00. I'll remind you then._"
        )
        assert.deepStrictEqual(all.map((moved) => [moved.status, moved.at.epochMilliseconds]), [
          ["sent", MINUTE],
          ["pending", HOUR]
        ])
      }))

    it.effect("Skip then a reason: the draft is dismissed with it, and the message says skipped", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const reminders = yield* Reminders
        const { thread, user } = yield* linkedUser
        const { reminder, suggestion } = yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* reminders.deliver(user.id, reminder.id)
        const [message] = yield* chat.messages(thread)

        yield* chat.interact(yield* chat.click(message!.id, "rs", { userId: LINKER }))
        yield* chat.interact(yield* chat.click(message!.id, "sb", { userId: LINKER }))
        const [edited] = yield* chat.messages(thread)
        const { events, suggestion: after } = yield* (yield* Suggestions).get(user.id, suggestion.id)

        assert.strictEqual(edited!.text, "Skipped. It stays in tide if you change your mind.")
        assert.deepStrictEqual(
          [after.status, events.at(-1)?.data],
          ["skipped", {
            kind: "skipped",
            reasons: ["notMyVoice"],
            note: null
          }]
        )
      }))

    it.effect("Posted from someone other than the person who linked the chat: nothing happens", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const reminders = yield* Reminders
        const { thread, user } = yield* linkedUser
        const { reminder } = yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* reminders.deliver(user.id, reminder.id)
        const [message] = yield* chat.messages(thread)

        yield* chat.interact(yield* chat.click(message!.id, "rp", { userId: "99" }))
        const [after] = yield* chat.messages(thread)

        assert.strictEqual(after!.text, message!.text)
      }))

    it.effect("Posted on another user's reminder (a forged value): ignored, and the owner's is untouched", () =>
      Effect.gen(function*() {
        const chat = yield* ChatTest.ChatTest
        const bot = yield* Chat.Chat
        const reminders = yield* Reminders
        const owner = yield* linkedUser
        const intruder = yield* linkedUser
        const { reminder, suggestion } = yield* scheduledPost(
          owner.user.id,
          "Typed errors",
          DateTime.makeUnsafe(MINUTE)
        )
        const forged = yield* bot.post(intruder.thread, {
          markdown: "Forged",
          actions: [
            yield* (yield* TelegramActions).button(
              owner.user.id,
              { _tag: "reminderPosted", reminderId: reminder.id },
              "Posted"
            )
          ]
        })

        yield* chat.interact(yield* chat.click(forged.id, "rp", { userId: LINKER }))
        const [edited] = yield* chat.messages(intruder.thread)

        assert.strictEqual(edited!.text, "Forged")
        assert.deepStrictEqual(
          [
            (yield* reminders.ofSuggestion(owner.user.id, suggestion.id)).map((owned) => owned.status),
            (yield* (yield* Suggestions).get(owner.user.id, suggestion.id)).suggestion.status,
            (yield* chat.messages(owner.thread)).length
          ],
          [["pending"], "scheduled", 0]
        )
      }))
  })
})
