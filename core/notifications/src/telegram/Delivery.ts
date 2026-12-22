/**
 * Telegram Bot API requests for outgoing notification messages.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Redacted } from "effect"
import { HttpClientRequest } from "effect/http"

import { TelegramConfig } from "./TelegramConfig.ts"
import { TelegramError } from "./TelegramError.ts"

/**
 * Builds a Bot API `sendMessage` request with link previews off and one inline button per reply token. Fails with
 * `InvalidToken` when the bot token is missing or malformed. The caller sends it.
 * @internal
 */
export const sendMessage = Effect.fnUntraced(
  function*(chat: string, text: string, buttons?: ReadonlyArray<{ label: string; token: string }>) {
    const { token } = yield* TelegramConfig

    if (token === undefined || !/^[0-9]+:[a-zA-Z0-9_-]+$/.test(Redacted.value(token))) {
      return yield* new TelegramError({ reason: "InvalidToken" })
    }

    return HttpClientRequest.post("https://api.telegram.org/bot" + Redacted.value(token) + "/sendMessage").pipe(
      HttpClientRequest.bodyJsonUnsafe({
        chat_id: chat,
        text,
        link_preview_options: { is_disabled: true },
        ...(buttons?.length &&
          {
            reply_markup: {
              inline_keyboard: buttons.map((
                { label, token }
              ) => [{ text: label, callback_data: "respond\u001f" + token }])
            }
          })
      })
    )
  }
)
