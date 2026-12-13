import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { TideApi } from "@envoyos/tide-domain/Api"
import { Conflict, Unavailable } from "@envoyos/tide-domain/Errors"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import { requireSession } from "../auth/Authentication.ts"
import { Notifications } from "../notifications/Notifications.ts"
import { TelegramLinks } from "./TelegramLinks.ts"

const TEST_MESSAGE = "This is a test from tide. Reminders and alerts will arrive in this chat."

/**
 * Linking a Telegram chat, from the web app's settings (a browser session; a device token can't).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const TelegramHandlers = HttpApiBuilder.group(
  TideApi,
  "telegram",
  Effect.fn(function*(handlers) {
    const links = yield* TelegramLinks
    const notifications = yield* Notifications
    const config = yield* TelegramConfig

    return handlers.handleAll({
      linkCode: Effect.fn(function*() {
        const { user } = yield* requireSession
        return yield* links.makeCode(user.id)
      }),
      link: Effect.fn(function*() {
        const { user } = yield* requireSession
        return yield* links.view(user.id)
      }),
      unlink: Effect.fn(function*() {
        const { user } = yield* requireSession
        yield* links.unlink(user.id)
      }),
      test: Effect.fn(function*() {
        const { user } = yield* requireSession
        if (config.token === undefined) {
          return yield* new Unavailable({ dependency: "telegram", retryAfterSeconds: null })
        }
        const outcome = yield* notifications.send(user.id, {
          kind: "test",
          key: `test:${crypto.randomUUID()}`,
          accountId: null,
          markdown: TEST_MESSAGE
        })
        if (outcome._tag === "NotLinked") return yield* new Conflict({ reason: "telegramNotLinked" })
      })
    })
  })
)
