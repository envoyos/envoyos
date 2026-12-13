import { assert, describe, layer } from "@effect/vitest"
import { DEFAULT_NOTIFICATIONS } from "@envoyos/tide-domain/settings/Settings"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { Reminders } from "../../../../src/modules/reminders/Reminders.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { linkedUser, scheduledPost, withLinkedChat } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { kind: "owner" } as const
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// The test clock stays at 1970-01-01T00:00Z. A reminder is delivered up to a minute before its time, so one scheduled
// a minute ahead is due now, and nothing here moves the clock (the reminder's workflow sleeps on it).
layer(TestFeatures)("Reminders", (it) => {
  describe("deliver", () => {
    it.effect("a reminder due: Sent, one message with the draft in the chat, and the reminder is sent", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const delivery = yield* reminders.deliver(user.id, pending!.id)
        const messages = yield* chat.messages(thread)
        const [after] = yield* reminders.ofSuggestion(user.id, made.id)

        assert.deepStrictEqual(delivery, { _tag: "Sent" })
        assert.deepStrictEqual(messages.map((message) => message.text), [
          "**Time to post on @sample123** (00:01), a post.\n\n> Typed errors"
        ])
        assert.strictEqual(after!.status, "sent")
      }))

    it.effect("turning off reminders cancels the delivery without sending it", () =>
      Effect.gen(function*() {
        const { thread, user } = yield* linkedUser
        const { reminder, suggestion } = yield* scheduledPost(user.id, "Typed errors", DateTime.makeUnsafe(MINUTE))
        yield* (yield* UserSettings).update(user.id, {
          notifications: { ...DEFAULT_NOTIFICATIONS, alerts: { ...DEFAULT_NOTIFICATIONS.alerts, reminder: false } }
        })
        const reminders = yield* Reminders
        const outcome = yield* reminders.deliver(user.id, reminder.id)
        const [after] = yield* reminders.ofSuggestion(user.id, suggestion.id)
        assert.deepStrictEqual(
          [outcome, after?.status, yield* (yield* ChatTest.ChatTest).messages(thread)],
          [{ _tag: "Gone" }, "cancelled", []]
        )
      }))

    it.effect("a reminder delivered twice: the second is Gone, and the chat has one message", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const deliveries = [
          yield* reminders.deliver(user.id, pending!.id),
          yield* reminders.deliver(user.id, pending!.id)
        ]

        assert.deepStrictEqual(deliveries, [{ _tag: "Sent" }, { _tag: "Gone" }])
        assert.strictEqual((yield* chat.messages(thread)).length, 1)
      }))

    it.effect("a reminder due in quiet hours: Later, at the end of quiet hours, and nothing sent", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* withLinkedChat()
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const delivery = yield* reminders.deliver(user.id, pending!.id)

        assert.deepStrictEqual(delivery, { _tag: "Later", at: DateTime.makeUnsafe(8 * HOUR) })
        assert.strictEqual((yield* chat.messages(thread)).length, 0)
        assert.strictEqual((yield* reminders.ofSuggestion(user.id, made.id))[0]!.status, "pending")
      }))

    it.effect("a reminder an hour ahead: Later, at its time", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(HOUR))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const delivery = yield* reminders.deliver(user.id, pending!.id)

        assert.deepStrictEqual(delivery, { _tag: "Later", at: DateTime.makeUnsafe(HOUR) })
      }))

    it.effect("a reminder whose post was skipped: Gone, and nothing sent", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const chat = yield* ChatTest.ChatTest
        const { thread, user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)
        yield* lifecycle.skip(user.id, ME, made.id, ["other"], undefined)

        const delivery = yield* reminders.deliver(user.id, pending!.id)

        assert.deepStrictEqual(delivery, { _tag: "Gone" })
        assert.strictEqual((yield* chat.messages(thread)).length, 0)
      }))

    it.effect("a user with no linked chat: Gone, and the reminder is cancelled", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const delivery = yield* reminders.deliver(user.id, pending!.id)

        assert.deepStrictEqual(delivery, { _tag: "Gone" })
        assert.strictEqual((yield* reminders.ofSuggestion(user.id, made.id))[0]!.status, "cancelled")
      }))
  })

  describe("slot", () => {
    it.effect("a pending reminder outside quiet hours: its time", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(2 * HOUR))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const slot = yield* reminders.slot(user.id, pending!.id)

        assert.deepStrictEqual(slot, DateTime.makeUnsafe(2 * HOUR))
      }))

    it.effect("a pending reminder in quiet hours: the end of quiet hours", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* withLinkedChat()
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(2 * HOUR))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const slot = yield* reminders.slot(user.id, pending!.id)

        assert.deepStrictEqual(slot, DateTime.makeUnsafe(8 * HOUR))
      }))

    it.effect("a reminder that was moved: null", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(2 * HOUR))
        const [old] = yield* reminders.ofSuggestion(user.id, made.id)
        yield* reminders.move(user.id, old!.id, "hour")

        assert.strictEqual(yield* reminders.slot(user.id, old!.id), null)
      }))
  })

  describe("render", () => {
    it.effect("a post: its message and an Open in X link to compose it", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const rendered = yield* reminders.render(user.id, pending!.id)

        assert.deepStrictEqual(
          [
            rendered?.markdown,
            rendered?.links.map((link) => [link._tag, "label" in link && link.label, "url" in link && link.url])
          ],
          [
            "**Time to post on @sample123** (00:01), a post.\n\n> Typed errors",
            [["LinkButton", "Open in X", "https://x.com/intent/post?text=Typed%20errors"]]
          ]
        )
      }))

    it.effect("another user's reminder: null", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const owner = (yield* linkedUser).user
        const other = (yield* linkedUser).user
        const account = yield* (yield* Accounts).create(owner.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          owner.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(owner.id, ME, made.id)
        yield* lifecycle.schedule(owner.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(owner.id, made.id)

        assert.strictEqual(yield* reminders.render(other.id, pending!.id), null)
      }))
  })

  describe("move", () => {
    it.effect("an hour later: a new pending reminder an hour from now, and the old one cancelled", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [old] = yield* reminders.ofSuggestion(user.id, made.id)

        const at = yield* reminders.move(user.id, old!.id, "hour")
        const all = yield* reminders.ofSuggestion(user.id, made.id)

        assert.deepStrictEqual(at, DateTime.makeUnsafe(HOUR))
        assert.deepStrictEqual(all.map((reminder) => [reminder.status, reminder.at.epochMilliseconds]), [
          ["cancelled", MINUTE],
          ["pending", HOUR]
        ])
      }))

    it.effect("tomorrow: a new pending reminder at the same time the next day", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(9 * HOUR))
        const [old] = yield* reminders.ofSuggestion(user.id, made.id)

        const at = yield* reminders.move(user.id, old!.id, "tomorrow")
        const all = yield* reminders.ofSuggestion(user.id, made.id)

        assert.deepStrictEqual(at, DateTime.makeUnsafe(DAY + 9 * HOUR))
        assert.deepStrictEqual(all.map((reminder) => [reminder.status, reminder.at.epochMilliseconds]), [
          ["cancelled", 9 * HOUR],
          ["pending", DAY + 9 * HOUR]
        ])
      }))

    it.effect("another user's reminder: null, and nothing changes for its owner", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const owner = (yield* linkedUser).user
        const other = (yield* linkedUser).user
        const account = yield* (yield* Accounts).create(owner.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          owner.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(owner.id, ME, made.id)
        yield* lifecycle.schedule(owner.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(owner.id, made.id)

        const at = yield* reminders.move(other.id, pending!.id, "hour")

        assert.strictEqual(at, null)
        assert.deepStrictEqual((yield* reminders.ofSuggestion(owner.id, made.id)).map((reminder) => reminder.status), [
          "pending"
        ])
      }))
  })

  describe("skip", () => {
    it.effect("a reminder's draft: dismissed with the reason, and the reminder cancelled", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const { user } = yield* linkedUser
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        yield* lifecycle.schedule(user.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(user.id, made.id)

        const skipped = yield* reminders.skip(user.id, pending!.id, "tooLate")
        const { events, suggestion } = yield* lifecycle.get(user.id, made.id)

        assert.strictEqual(skipped, true)
        assert.deepStrictEqual(
          [suggestion.status, events.at(-1)?.data],
          ["skipped", {
            kind: "skipped",
            reasons: ["tooLate"],
            note: null
          }]
        )
        assert.strictEqual((yield* reminders.ofSuggestion(user.id, made.id))[0]!.status, "cancelled")
      }))

    it.effect("another user's reminder: false, and its draft stays scheduled", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const owner = (yield* linkedUser).user
        const other = (yield* linkedUser).user
        const account = yield* (yield* Accounts).create(owner.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          owner.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(owner.id, ME, made.id)
        yield* lifecycle.schedule(owner.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(owner.id, made.id)

        const skipped = yield* reminders.skip(other.id, pending!.id, "other")

        assert.strictEqual(skipped, false)
        assert.strictEqual((yield* lifecycle.get(owner.id, made.id)).suggestion.status, "scheduled")
      }))
  })

  describe("suggestionOf", () => {
    it.effect("the user's reminder: its suggestion, and for another user: null", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const reminders = yield* Reminders
        const owner = (yield* linkedUser).user
        const other = (yield* linkedUser).user
        const account = yield* (yield* Accounts).create(owner.id, accountInput("sample123"))
        const made = (yield* lifecycle.create(
          owner.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(owner.id, ME, made.id)
        yield* lifecycle.schedule(owner.id, ME, made.id, DateTime.makeUnsafe(MINUTE))
        const [pending] = yield* reminders.ofSuggestion(owner.id, made.id)

        assert.deepStrictEqual(
          [yield* reminders.suggestionOf(owner.id, pending!.id), yield* reminders.suggestionOf(other.id, pending!.id)],
          [made.id, null]
        )
      }))
  })

  describe("timeLabel", () => {
    it.effect("a time today: the time on the user's clock", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const label = yield* (yield* Reminders).timeLabel(user.id, DateTime.makeUnsafe(14 * HOUR + 30 * MINUTE))

        assert.strictEqual(label, "14:30")
      }))

    it.effect("a time tomorrow: tomorrow at that time", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const label = yield* (yield* Reminders).timeLabel(user.id, DateTime.makeUnsafe(DAY + 9 * HOUR))

        assert.strictEqual(label, "tomorrow at 09:00")
      }))

    it.effect("a time in three days: the date and the time", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture

        const label = yield* (yield* Reminders).timeLabel(user.id, DateTime.makeUnsafe(3 * DAY + 9 * HOUR))

        assert.strictEqual(label, "1970-01-04 at 09:00")
      }))

    it.effect("a user in Kolkata: their clock, not UTC", () =>
      Effect.gen(function*() {
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { timeZone: "Asia/Kolkata" })

        const label = yield* (yield* Reminders).timeLabel(user.id, DateTime.makeUnsafe(2 * HOUR))

        assert.strictEqual(label, "07:30")
      }))
  })
})
