import { assert, describe, layer } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as TestClock from "effect/testing/TestClock"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Alerts } from "../../../../src/modules/alerts/Alerts.ts"
import { Memory } from "../../../../src/modules/memory/Memory.ts"
import { People } from "../../../../src/modules/people/People.ts"
import { PeopleStats } from "../../../../src/modules/people/PeopleStats.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { TelegramActions } from "../../../../src/modules/telegram/TelegramActions.ts"
import { Database } from "../../../../src/platform/db/Database.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { fullPerson } from "../../../fixtures/People.ts"
import { plainPost } from "../../../fixtures/Posts.ts"
import { linkedUser } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { savePosts } from "../../../utils/TestCaptures.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

// Every test starts the test clock at midnight UTC (it is shared by the tests of a file, and these move it): the brief
// goes at 07:30 and the capture nudge at 18:00.
layer(TestFeatures)("Alerts", (it) => {
  describe("brief", () => {
    it.effect("before the brief time: nothing sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))

        const sent = yield* (yield* Alerts).brief(user.id)

        assert.deepStrictEqual([sent, (yield* chat.messages(thread)).length], [0, 0])
      }))

    it.effect("after the brief time: one message with the account's brief", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("8 hours")

        const sent = yield* (yield* Alerts).brief(user.id)
        const messages = yield* chat.messages(thread)

        assert.strictEqual(sent, 1)
        assert.strictEqual(messages.length, 1)
        assert.strictEqual(
          messages[0]!.text,
          "**Your morning brief**\n\n**Today on [@sample123](https://x.com/sample123)**"
        )
        assert.strictEqual((yield* chat.click(messages[0]!.id, "ba")).id, "ba")
      }))

    it.effect("the brief's reply button starts with the waiting post on the right account", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(8 * 3_600_000)
        const { thread, user } = yield* linkedUser
        const chat = yield* ChatTest.ChatTest
        const accounts = yield* Accounts
        yield* accounts.create(user.id, accountInput("me"))
        const me = "100" as XUserId
        const account = (yield* accounts.identify(user.id, "me", me))!
        const ana = fullPerson({ id: "201" as XUserId, handle: "ana" })
        yield* (yield* People).save(yield* Database, user.id, [{ user: ana, seenAt: yield* DateTime.now }])
        yield* savePosts(user.id, [plainPost({
          id: "11" as XPostId,
          authorId: ana.id,
          conversationId: "11" as XPostId,
          replyTo: { postId: "1" as XPostId, userId: me, handle: "me" },
          createdAt: DateTime.makeUnsafe(0)
        })])
        yield* (yield* PeopleStats).refresh(user.id, account.id)

        yield* (yield* Alerts).brief(user.id)
        const [message] = yield* chat.messages(thread)
        const reply = yield* chat.click(message!.id, "br")
        assert.deepStrictEqual(yield* (yield* TelegramActions).take(user.id, reply.value!), {
          _tag: "Action",
          action: { _tag: "briefReply", accountId: account.id, postId: "11" as XPostId }
        })
      }))

    it.effect("called again the same day: nothing more is sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const alerts = yield* Alerts
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("8 hours")

        const sent = [yield* alerts.brief(user.id), yield* alerts.brief(user.id)]

        assert.deepStrictEqual([sent, (yield* chat.messages(thread)).length], [[1, 0], 1])
      }))

    it.effect("the next day: sent again", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const alerts = yield* Alerts
        const { user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("8 hours")
        yield* alerts.brief(user.id)

        yield* TestClock.adjust("24 hours")

        assert.strictEqual(yield* alerts.brief(user.id), 1)
      }))

    it.effect("a user without a linked chat: nothing sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("8 hours")

        assert.strictEqual(yield* (yield* Alerts).brief(user.id), 0)
      }))

    it.effect("a user with no accounts: nothing sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { user } = yield* linkedUser
        yield* TestClock.adjust("8 hours")

        assert.strictEqual(yield* (yield* Alerts).brief(user.id), 0)
      }))
  })

  describe("proposals", () => {
    it.effect("sends proposals older than three days once per week after 10:00 local on Sunday", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { thread, user } = yield* linkedUser
        const alerts = yield* Alerts
        yield* (yield* UserSettings).update(user.id, { timeZone: "Asia/Kolkata" })
        yield* (yield* Memory).write(
          user.id,
          { kind: "model", job: "personSummary", model: "small" },
          { scope: "you", kind: "idea", text: "A thread on typed errors.", source: "agent" }
        )
        yield* TestClock.adjust("76 hours")
        const early = yield* alerts.proposals(user.id)
        yield* TestClock.adjust("30 minutes")
        const due = yield* alerts.proposals(user.id)
        const duplicate = yield* alerts.proposals(user.id)
        yield* TestClock.adjust("7 days")
        const next = yield* alerts.proposals(user.id)
        assert.deepStrictEqual([early, due, duplicate, next], [0, 1, 0, 1])
        assert.deepStrictEqual((yield* (yield* ChatTest.ChatTest).messages(thread)).map((message) => message.text), [
          "1 memory proposal is waiting, the oldest for 3 days. Accept or reject them with /memory or in Settings.",
          "1 memory proposal is waiting, the oldest for 10 days. Accept or reject them with /memory or in Settings."
        ])
      }))
  })

  describe("captureNudge", () => {
    it.effect("before 18:00: nothing sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("17 hours")

        assert.strictEqual(yield* (yield* Alerts).captureNudge(user.id), 0)
      }))

    it.effect("after 18:00 with an account never captured: one message naming it", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("19 hours")

        const sent = yield* (yield* Alerts).captureNudge(user.id)

        assert.strictEqual(sent, 1)
        assert.deepStrictEqual((yield* chat.messages(thread)).map((message) => message.text), [
          "tide hasn't seen @sample123 today. Open X with the extension on to catch up."
        ])
      }))

    it.effect("called again the same evening: nothing more is sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const alerts = yield* Alerts
        const { user } = yield* linkedUser
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("19 hours")

        const sent = [yield* alerts.captureNudge(user.id), yield* alerts.captureNudge(user.id)]

        assert.deepStrictEqual(sent, [1, 0])
      }))

    it.effect("a user with no accounts: nothing to nudge about", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { user } = yield* linkedUser
        yield* TestClock.adjust("19 hours")

        assert.strictEqual(yield* (yield* Alerts).captureNudge(user.id), 0)
      }))

    it.effect("a user without a linked chat: nothing sent", () =>
      Effect.gen(function*() {
        yield* TestClock.setTime(0)
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        yield* TestClock.adjust("19 hours")

        assert.strictEqual(yield* (yield* Alerts).captureNudge(user.id), 0)
      }))
  })
})
