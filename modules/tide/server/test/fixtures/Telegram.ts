// A user with a Telegram chat linked, for tests of what tide sends and how the bot answers.
import type { UserId } from "@envoyos/tide-domain/Ids"
import * as ChatInteraction from "effect/chat/ChatInteraction"
import * as ChatTest from "effect/chat/ChatTest"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { Accounts } from "../../src/modules/accounts/Accounts.ts"
import { Reminders } from "../../src/modules/reminders/Reminders.ts"
import { UserSettings } from "../../src/modules/settings/UserSettings.ts"
import { Suggestions } from "../../src/modules/suggestions/Suggestions.ts"
import { TelegramLinks } from "../../src/modules/telegram/TelegramLinks.ts"
import { accountInput } from "./Accounts.ts"
import { ownerFixture } from "./Users.ts"

const numbered = new WeakSet<object>()

/**
 * A new direct chat with an id no other test worker's chats have, and linked to nobody. `ChatTest` numbers its chats
 * from 1 in every test file, and the files share one database, where a chat links to one user: two files linking `d1`
 * at once would unlink each other, so each worker numbers from a range of its own; and a file that ran earlier in the
 * same worker may have left `d1` linked, so the chat starts unlinked.
 */
export const directThread = Effect.gen(function*() {
  const chat = yield* ChatTest.ChatTest
  if (!numbered.has(chat)) {
    numbered.add(chat)
    for (let n = 0; n < Number(process.env["VITEST_POOL_ID"] ?? 0) * 20_000; n++) yield* chat.makeThread("direct")
  }
  const thread = yield* chat.makeThread("direct")
  yield* (yield* TelegramLinks).unlinkChat(thread.id)
  return thread
})

/** The Telegram account that links the chat in `linkedUser`. */
export const LINKER = "42"

/** A new user, and a new direct chat linked to them by `telegramUserId`. */
export const withLinkedChat = Effect.fnUntraced(function*(telegramUserId: string = LINKER) {
  const links = yield* TelegramLinks
  const { user } = yield* ownerFixture
  const thread = yield* directThread
  const code = yield* links.makeCode(user.id)
  yield* links.redeem(new URL(code.url).searchParams.get("start")!, { chatId: thread.id, telegramUserId, name: null })
  return { user, thread }
})

/**
 * A user with a linked chat and no quiet hours. The test clock starts at midnight UTC, inside the default quiet
 * hours, which tests that are not about them would otherwise run into.
 */
export const linkedUser = Effect.gen(function*() {
  const linked = yield* withLinkedChat()
  yield* (yield* UserSettings).update(linked.user.id, { quietHours: null })
  return linked
})

/** The user's account `@sample123` with a post of `text` scheduled for `at`, and the reminder that makes. */
export const scheduledPost = Effect.fnUntraced(function*(userId: UserId, text: string, at: DateTime.Utc) {
  const lifecycle = yield* Suggestions
  const origin = { kind: "owner" } as const
  const account = yield* (yield* Accounts).create(userId, accountInput("sample123"))
  const { suggestion } = yield* lifecycle.create(
    userId,
    origin,
    { account: account.id, kind: "post", draft: { kind: "post", text } },
    { dryRun: false }
  )
  yield* lifecycle.keep(userId, origin, suggestion.id)
  yield* lifecycle.schedule(userId, origin, suggestion.id, at)
  const [reminder] = yield* (yield* Reminders).ofSuggestion(userId, suggestion.id)
  return { account, suggestion, reminder: reminder! }
})

/** What the bot answers a command with: a public reply in the chat. */
export const botSays = (markdown: string) => ChatInteraction.respond({ markdown, visibility: "public" })
