/**
 * Typed failures of the Telegram Bot API adapter.
 *
 * @stability unstable
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * A Telegram request could not run or returned nothing usable. `InvalidToken` means `TELEGRAM_BOT_TOKEN` is not a bot
 * token. `PhotoUnavailable` means a photo could not be fetched in full within its size and time bounds.
 * `WebhookSecretMissing` means a production bot has no `TELEGRAM_WEBHOOK_SECRET` to authenticate its webhook.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class TelegramError extends Schema.TaggedError<TelegramError>()("TelegramError", {
  reason: Schema.Literals(["InvalidToken", "PhotoUnavailable", "WebhookSecretMissing"])
}) {}
