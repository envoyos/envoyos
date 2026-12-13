import { assert, describe, layer } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { AskChat } from "../../../../src/modules/telegram/AskChat.ts"
import { TelegramLinks } from "../../../../src/modules/telegram/TelegramLinks.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { directThread, linkedUser } from "../../../fixtures/Telegram.ts"
import { ownerFixture, testClient } from "../../../fixtures/Users.ts"
import { RecordedModel } from "../../../utils/RecordedModel.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

layer(TestFeatures)("TelegramLinks", (it) => {
  describe("makeCode", () => {
    it.effect("a link to the bot with a one-time code, valid for 15 minutes", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture

        const now = yield* DateTime.now

        const code = yield* links.makeCode(user.id)

        assert.match(code.url, /^https:\/\/t\.me\/tide_test_bot\?start=[A-Za-z0-9_-]{24}$/)
        assert.strictEqual(code.expiresAt.epochMilliseconds - now.epochMilliseconds, 15 * 60 * 1000)
      }))
  })

  describe("redeem", () => {
    it.effect("a fresh code from a chat: linked, and the user's link shows the person's name", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const code = yield* links.makeCode(user.id)
        const now = yield* DateTime.now

        const result = yield* links.redeem(new URL(code.url).searchParams.get("start")!, {
          chatId: thread.id,
          telegramUserId: "42",
          name: "Morgan"
        })
        const view = yield* links.view(user.id)

        assert.strictEqual(result, "linked")
        assert.deepStrictEqual([view?.name, view?.linkedAt.epochMilliseconds], ["Morgan", now.epochMilliseconds])
      }))

    it.effect("a user with no link: the view is null", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        assert.strictEqual(yield* (yield* TelegramLinks).view(user.id), null)
      }))

    it.effect("a code used twice: the second time refused", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const first = yield* directThread
        const second = yield* directThread
        const start = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        const results = [
          yield* links.redeem(start, { chatId: first.id, telegramUserId: "42", name: null }),
          yield* links.redeem(start, { chatId: second.id, telegramUserId: "43", name: null })
        ]

        assert.deepStrictEqual(results, ["linked", "refused"])
        assert.strictEqual((yield* links.ofUser(user.id))?.chatId, first.id)
      }))

    it.effect("a code after 16 minutes: refused, and nothing linked", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const start = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        yield* TestClock.adjust("16 minutes")
        const result = yield* links.redeem(start, { chatId: thread.id, telegramUserId: "42", name: null })

        assert.deepStrictEqual([result, yield* links.view(user.id)], ["refused", null])
      }))

    it.effect("a code after 14 minutes: linked", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const start = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        yield* TestClock.adjust("14 minutes")
        const result = yield* links.redeem(start, { chatId: thread.id, telegramUserId: "42", name: null })

        assert.strictEqual(result, "linked")
      }))

    it.effect("a new code: the earlier one is refused, the new one links", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const old = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!
        const fresh = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!

        const results = [
          yield* links.redeem(old, { chatId: thread.id, telegramUserId: "42", name: null }),
          yield* links.redeem(fresh, { chatId: thread.id, telegramUserId: "42", name: null })
        ]

        assert.deepStrictEqual(results, ["refused", "linked"])
      }))

    it.effect("a made-up code: refused", () =>
      Effect.gen(function*() {
        const thread = yield* directThread

        const result = yield* (yield* TelegramLinks).redeem("not-a-code", {
          chatId: thread.id,
          telegramUserId: "42",
          name: null
        })

        assert.strictEqual(result, "refused")
      }))

    it.effect("a chat linked by another user's code: it moves to them, the first user is unlinked", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const first = (yield* ownerFixture).user
        const second = (yield* ownerFixture).user
        const thread = yield* directThread
        const startOf = (code: { readonly url: string }) => new URL(code.url).searchParams.get("start")!

        yield* links.redeem(startOf(yield* links.makeCode(first.id)), {
          chatId: thread.id,
          telegramUserId: "42",
          name: null
        })
        yield* links.redeem(startOf(yield* links.makeCode(second.id)), {
          chatId: thread.id,
          telegramUserId: "43",
          name: null
        })

        assert.deepStrictEqual(
          [yield* links.view(first.id), (yield* links.ofChat(thread.id))?.userId],
          [null, second.id]
        )
      }))
  })

  describe("unlinkChat", () => {
    it.effect("a linked chat: the user is unlinked", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        const thread = yield* directThread
        const start = new URL((yield* links.makeCode(user.id)).url).searchParams.get("start")!
        yield* links.redeem(start, { chatId: thread.id, telegramUserId: "42", name: null })

        yield* links.unlinkChat(thread.id)

        assert.deepStrictEqual([yield* links.view(user.id), yield* links.ofChat(thread.id)], [null, undefined])
      }))
  })

  it.effect("deleting the account under discussion clears the conversation and keeps the linked chat", () =>
    Effect.gen(function*() {
      const { user, thread } = yield* linkedUser
      const accounts = yield* Accounts
      const account = yield* accounts.create(user.id, accountInput("writing"))
      const links = yield* TelegramLinks
      const text = "What could I write next?"
      yield* (yield* RecordedModel).record({ to: text, rounds: [[{ text: "Share a lesson." }]] })
      yield* (yield* AskChat).turn({ thread, userId: user.id, account: account.id, text })
      assert.isString((yield* links.ofUser(user.id))?.conversationId)

      yield* accounts.remove(user.id, account.id, testClient)

      const link = yield* links.ofUser(user.id)
      assert.deepStrictEqual([link?.chatId, link?.conversationId], [thread.id, null])
    }))

  describe("unlink", () => {
    it.effect("a user's link: removed, and another user's stays", () =>
      Effect.gen(function*() {
        const links = yield* TelegramLinks
        const mine = (yield* ownerFixture).user
        const other = (yield* ownerFixture).user
        const mineThread = yield* directThread
        const otherThread = yield* directThread
        const startOf = (code: { readonly url: string }) => new URL(code.url).searchParams.get("start")!
        yield* links.redeem(startOf(yield* links.makeCode(mine.id)), {
          chatId: mineThread.id,
          telegramUserId: "42",
          name: null
        })
        yield* links.redeem(startOf(yield* links.makeCode(other.id)), {
          chatId: otherThread.id,
          telegramUserId: "43",
          name: null
        })

        yield* links.unlink(mine.id)

        assert.deepStrictEqual(
          [yield* links.view(mine.id), (yield* links.ofUser(other.id))?.chatId],
          [null, otherThread.id]
        )
      }))
  })
})
