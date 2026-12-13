import { assert, describe, layer } from "@effect/vitest"
import { Unavailable } from "@envoyos/tide-domain/Errors"
import { DEFAULT_NOTIFICATIONS } from "@envoyos/tide-domain/settings/Settings"
import { Forbidden, Transport } from "effect/chat/ChatError"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Notifications } from "../../../../src/modules/notifications/Notifications.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { TelegramLinks } from "../../../../src/modules/telegram/TelegramLinks.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { linkedUser, withLinkedChat } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("Notifications", (it) => {
  describe("send", () => {
    it.effect("a user with no linked chat: NotLinked, and nothing is kept for the key", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* ownerFixture

        const outcome = yield* notifications.send(user.id, {
          kind: "brief",
          key: "brief:1970-01-01",
          accountId: null,
          markdown: "Hello"
        })

        assert.deepStrictEqual(
          [outcome, yield* notifications.wasSent(user.id, "brief:1970-01-01")],
          [{ _tag: "NotLinked" }, false]
        )
      }))

    it.effect("a linked user: Sent, and the chat has the message as written", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser

        const outcome = yield* notifications.send(user.id, {
          kind: "brief",
          key: "brief:1970-01-01",
          accountId: null,
          markdown: "**Today**\n- Typed errors"
        })
        const messages = yield* chat.messages(thread)

        assert.deepStrictEqual(outcome, { _tag: "Sent", chatId: thread.id, messageId: messages[0]!.id })
        assert.deepStrictEqual(messages.map((message) => message.text), ["**Today**\n- Typed errors"])
        assert.isTrue(yield* notifications.wasSent(user.id, "brief:1970-01-01"))
      }))

    it.effect("the same key twice: Duplicate, and the chat has one message", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const message = { kind: "brief", key: "brief:1970-01-01", accountId: null, markdown: "Hello" } as const

        const outcomes = [yield* notifications.send(user.id, message), yield* notifications.send(user.id, message)]

        assert.deepStrictEqual(outcomes.map((outcome) => outcome._tag), ["Sent", "Duplicate"])
        assert.strictEqual((yield* chat.messages(thread)).length, 1)
      }))

    it.effect("the same key for two users: each is sent one", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const first = yield* linkedUser
        const second = yield* linkedUser
        const message = { kind: "brief", key: "brief:1970-01-01", accountId: null, markdown: "Hello" } as const

        const outcomes = [
          yield* notifications.send(first.user.id, message),
          yield* notifications.send(second.user.id, message)
        ]

        assert.deepStrictEqual(outcomes.map((outcome) => outcome._tag), ["Sent", "Sent"])
      }))

    it.effect("an alert in quiet hours: Held quiet, nothing sent, and its key stays free", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* withLinkedChat()

        const outcome = yield* notifications.send(user.id, {
          kind: "replyWindow",
          key: "hot:1",
          accountId: null,
          markdown: "Hello"
        })

        assert.deepStrictEqual(outcome, { _tag: "Held", reason: "quiet" })
        assert.deepStrictEqual(
          [(yield* chat.messages(thread)).length, yield* notifications.wasSent(user.id, "hot:1")],
          [
            0,
            false
          ]
        )
      }))

    it.effect("an alert while paused: Held quiet", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* linkedUser
        const settings = yield* UserSettings
        const current = yield* settings.get(user.id)
        yield* settings.update(user.id, {
          notifications: {
            ...current.notifications,
            pausedUntil: DateTime.addDuration(yield* DateTime.now, Duration.hours(1))
          }
        })

        const outcome = yield* notifications.send(user.id, {
          kind: "replyWindow",
          key: "hot:1",
          accountId: null,
          markdown: "Hello"
        })

        assert.deepStrictEqual(outcome, { _tag: "Held", reason: "quiet" })
      }))

    it.effect("a reminder in quiet hours: Sent", () =>
      Effect.gen(function*() {
        const { thread, user } = yield* withLinkedChat()

        const outcome = yield* (yield* Notifications).send(user.id, {
          kind: "reminder",
          key: "reminder:1",
          accountId: null,
          markdown: "Time to post"
        })

        assert.deepStrictEqual([outcome._tag, outcome._tag === "Sent" && outcome.chatId === thread.id], ["Sent", true])
      }))

    it.effect("an alert switched off: Held off", () =>
      Effect.gen(function*() {
        const { user } = yield* linkedUser
        const settings = yield* UserSettings
        yield* settings.update(user.id, {
          notifications: { ...DEFAULT_NOTIFICATIONS, alerts: { ...DEFAULT_NOTIFICATIONS.alerts, replyWindow: false } }
        })

        const outcome = yield* (yield* Notifications).send(user.id, {
          kind: "replyWindow",
          key: "hot:1",
          accountId: null,
          markdown: "Hello"
        })

        assert.deepStrictEqual(outcome, { _tag: "Held", reason: "off" })
      }))

    it.effect("an alert about a muted account: Held muted", () =>
      Effect.gen(function*() {
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* (yield* UserSettings).update(user.id, {
          notifications: { ...DEFAULT_NOTIFICATIONS, mutedAccounts: [account.id] }
        })

        const outcome = yield* (yield* Notifications).send(user.id, {
          kind: "replyWindow",
          key: "hot:1",
          accountId: account.id,
          markdown: "Hello"
        })

        assert.deepStrictEqual(outcome, { _tag: "Held", reason: "muted" })
      }))

    it.effect("a third alert with a daily cap of two: Held dailyCap", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* linkedUser
        yield* (yield* UserSettings).update(user.id, { notifications: { ...DEFAULT_NOTIFICATIONS, dailyCap: 2 } })

        const outcomes = []
        for (const n of [1, 2, 3]) {
          outcomes.push(
            yield* notifications.send(user.id, { kind: "brief", key: `brief:${n}`, accountId: null, markdown: "Hi" })
          )
        }

        assert.deepStrictEqual(outcomes.map((outcome) => outcome._tag === "Held" ? outcome.reason : outcome._tag), [
          "Sent",
          "Sent",
          "dailyCap"
        ])
      }))

    it.effect("a reminder past the daily cap: Sent", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* linkedUser
        yield* (yield* UserSettings).update(user.id, { notifications: { ...DEFAULT_NOTIFICATIONS, dailyCap: 1 } })
        yield* notifications.send(user.id, { kind: "brief", key: "brief:1", accountId: null, markdown: "Hi" })

        const outcome = yield* notifications.send(user.id, {
          kind: "reminder",
          key: "reminder:1",
          accountId: null,
          markdown: "Time to post"
        })

        assert.strictEqual(outcome._tag, "Sent")
      }))

    it.effect("a fourth milestone in a day: Held kindCap", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* linkedUser

        const outcomes = []
        for (const n of [1, 2, 3, 4]) {
          outcomes.push(
            yield* notifications.send(user.id, { kind: "milestone", key: `mile:${n}`, accountId: null, markdown: "Hi" })
          )
        }

        assert.deepStrictEqual(outcomes.map((outcome) => outcome._tag === "Held" ? outcome.reason : outcome._tag), [
          "Sent",
          "Sent",
          "Sent",
          "kindCap"
        ])
      }))

    it.effect("Telegram says the person blocked the bot: NotLinked, the chat is unlinked and the key is free", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* chat.failNext("post", new Forbidden({ detail: "blocked" }))

        const outcome = yield* notifications.send(user.id, {
          kind: "brief",
          key: "brief:1",
          accountId: null,
          markdown: "Hi"
        })

        assert.deepStrictEqual(outcome, { _tag: "NotLinked" })
        assert.deepStrictEqual(
          [yield* (yield* TelegramLinks).ofChat(thread.id), yield* notifications.wasSent(user.id, "brief:1")],
          [undefined, false]
        )
      }))

    it.effect("Telegram refusing for another reason: Unavailable, the link stays and the key is free", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const chat = yield* ChatTest.ChatTest
        const { user } = yield* linkedUser
        yield* chat.failNext("post", new Transport({ retry: "denied", detail: "down" }))

        const error = yield* notifications.send(user.id, {
          kind: "brief",
          key: "brief:1",
          accountId: null,
          markdown: "Hi"
        }).pipe(Effect.flip)

        assert.deepStrictEqual(error, new Unavailable({ dependency: "telegram", retryAfterSeconds: null }))
        assert.deepStrictEqual(
          [(yield* (yield* TelegramLinks).view(user.id)) !== null, yield* notifications.wasSent(user.id, "brief:1")],
          [true, false]
        )
      }))
  })

  describe("sentToday", () => {
    it.effect("two digests and a hot reply: the total and each kind", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const { user } = yield* linkedUser
        yield* notifications.send(user.id, { kind: "brief", key: "brief:1", accountId: null, markdown: "Hi" })
        yield* notifications.send(user.id, { kind: "brief", key: "brief:2", accountId: null, markdown: "Hi" })
        yield* notifications.send(user.id, { kind: "replyWindow", key: "hot:1", accountId: null, markdown: "Hi" })

        assert.deepStrictEqual(yield* notifications.sentToday(user.id), {
          total: 3,
          byKind: { brief: 2, replyWindow: 1 }
        })
      }))

    it.effect("another user's messages: not counted", () =>
      Effect.gen(function*() {
        const notifications = yield* Notifications
        const first = yield* linkedUser
        const second = yield* linkedUser
        yield* notifications.send(first.user.id, { kind: "brief", key: "brief:1", accountId: null, markdown: "Hi" })

        assert.deepStrictEqual(yield* notifications.sentToday(second.user.id), { total: 0, byKind: {} })
      }))
  })
})
