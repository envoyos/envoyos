import { Config, Effect, Redacted } from "effect"
import { HttpClientRequest } from "effect/http"

/** @internal */
export const sendMessage = Effect.fnUntraced(
  function*(chat: string, text: string, button?: { app: string; token: string }) {
    const token = yield* Config.Redacted("TELEGRAM_BOT_TOKEN")

    if (!/^[0-9]+:[a-zA-Z0-9_-]+$/.test(Redacted.value(token))) return yield* Effect.fail("InvalidToken")

    return HttpClientRequest.post("https://api.telegram.org/bot" + Redacted.value(token) + "/sendMessage").pipe(
      HttpClientRequest.bodyJsonUnsafe({
        chat_id: chat,
        text,
        link_preview_options: { is_disabled: true },
        ...(button &&
          {
            reply_markup: {
              inline_keyboard: [[{ text: "Respond to " + button.app, callback_data: "respond\u001f" + button.token }]]
            }
          })
      })
    )
  }
)
