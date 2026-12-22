/**
 * Telegram bot settings read from the environment.
 * @stability unstable
 * @since 0.0.1
 */
import { Config, Context, Effect, Layer, Option, type Redacted } from "effect"

/**
 * The Telegram bot's settings, read once when the layer builds:
 * - `token` is `TELEGRAM_BOT_TOKEN` (from @BotFather, redacted). It turns the bot on. Without it nothing is sent.
 * - `username` is `TELEGRAM_BOT_USERNAME`, the handle for the links that link a chat.
 * - `environment` is `ENVIRONMENT`. Production registers a webhook and development polls for updates.
 * - `webhookSecret` is `TELEGRAM_WEBHOOK_SECRET`. The production webhook refuses to start without it.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class TelegramConfig extends Context.Service<TelegramConfig, {
  readonly token: Redacted.Redacted<string> | undefined
  readonly username: string | undefined
  readonly environment: string
  readonly webhookSecret: Redacted.Redacted<string> | undefined
}>()("@envoyos/notifications/telegram/TelegramConfig") {
  static readonly layer = Layer.effect(
    TelegramConfig,
    Effect.gen(function*() {
      const token = Option.getOrUndefined(yield* Config.option(Config.Redacted("TELEGRAM_BOT_TOKEN")))
      const username = yield* Config.option(Config.String("TELEGRAM_BOT_USERNAME"))
      const environment = yield* Config.String("ENVIRONMENT").pipe(Config.withDefault("production"))
      const webhookSecret = yield* Config.option(Config.Redacted("TELEGRAM_WEBHOOK_SECRET"))

      return {
        token,
        username: Option.getOrUndefined(username)?.replace(/^@/, ""),
        environment,
        webhookSecret: Option.getOrUndefined(webhookSecret)
      }
    })
  )
}
