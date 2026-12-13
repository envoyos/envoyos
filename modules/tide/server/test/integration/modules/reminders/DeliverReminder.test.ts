import { assert, describe, layer } from "@effect/vitest"
import * as ChatTest from "effect/chat/ChatTest"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { Accounts } from "../../../../src/modules/accounts/Accounts.ts"
import { DeliverReminder } from "../../../../src/modules/reminders/DeliverReminder.ts"
import { Reminders } from "../../../../src/modules/reminders/Reminders.ts"
import { UserSettings } from "../../../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../../../src/modules/suggestions/Suggestions.ts"
import { TelegramLinks } from "../../../../src/modules/telegram/TelegramLinks.ts"
import { accountInput } from "../../../fixtures/Accounts.ts"
import { directThread } from "../../../fixtures/Telegram.ts"
import { ownerFixture } from "../../../fixtures/Users.ts"
import { TestFeatures } from "../../../utils/TestFeatures.ts"

const ME = { kind: "owner" } as const

// Real time: the reminder's workflow sleeps on the engine's clock, and its steps read the database as they go, so the
// test awaits the workflow itself rather than moving a test clock past steps that haven't registered yet.
layer(TestFeatures, { excludeTestServices: true, timeout: "30 seconds" })("DeliverReminder", (it) => {
  describe("DeliverReminder", () => {
    it.effect("a post scheduled two seconds ahead: one reminder in the chat, at its time, then sent", () =>
      Effect.gen(function*() {
        const lifecycle = yield* Suggestions
        const chat = yield* ChatTest.ChatTest
        const links = yield* TelegramLinks
        const { user } = yield* ownerFixture
        yield* (yield* UserSettings).update(user.id, { quietHours: null })
        const account = yield* (yield* Accounts).create(user.id, accountInput("sample123"))
        const thread = yield* directThread
        const code = yield* links.makeCode(user.id)
        yield* links.redeem(new URL(code.url).searchParams.get("start")!, {
          chatId: thread.id,
          telegramUserId: "42",
          name: null
        })
        const made = (yield* lifecycle.create(
          user.id,
          ME,
          { account: account.id, kind: "post", draft: { kind: "post", text: "Typed errors" } },
          { dryRun: false }
        )).suggestion
        yield* lifecycle.keep(user.id, ME, made.id)
        const at = DateTime.addDuration(yield* DateTime.now, Duration.seconds(2))
        yield* lifecycle.schedule(user.id, ME, made.id, at)
        const [pending] = yield* (yield* Reminders).ofSuggestion(user.id, made.id)

        yield* DeliverReminder.execute({ userId: user.id, reminderId: pending!.id })
        const messages = yield* chat.messages(thread)
        const [after] = yield* (yield* Reminders).ofSuggestion(user.id, made.id)

        assert.strictEqual(messages.length, 1)
        assert.isTrue(messages[0]!.text.includes("Typed errors"))
        assert.isTrue(DateTime.isGreaterThanOrEqualTo(messages[0]!.timestamp, at))
        assert.strictEqual(after!.status, "sent")
      }))
  })
})
