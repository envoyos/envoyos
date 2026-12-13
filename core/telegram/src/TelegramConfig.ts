import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type * as Redacted from "effect/Redacted"

/**
 * The Telegram bot's settings: `ENVOYOS_TELEGRAM_BOT_TOKEN` (from @BotFather, redacted) turns the bot on, and
 * `ENVOYOS_TELEGRAM_BOT_USERNAME` is its handle, for the links that link a chat. Without a token nothing is sent.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelegramConfig extends Context.Service<TelegramConfig, {
  readonly token: Redacted.Redacted<string> | undefined
  readonly username: string | undefined
}>()("@envoyos/notifications/TelegramConfig") {
  static readonly layer = Layer.effect(
    TelegramConfig,
    Effect.gen(function*() {
      const token = yield* Config.option(Config.Redacted("ENVOYOS_TELEGRAM_BOT_TOKEN"))
      const username = yield* Config.option(Config.String("ENVOYOS_TELEGRAM_BOT_USERNAME"))
      return {
        token: Option.getOrUndefined(token),
        username: Option.getOrUndefined(username)?.replace(/^@/, "")
      }
    })
  )
}
