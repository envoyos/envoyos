import { Config, Effect, Redacted } from "effect"
import { HttpClientRequest } from "effect/http"

/** @internal */
export const sendMessage = Effect.fnUntraced(function*(chat: string, text: string) {
  const token = yield* Config.Redacted("ENVOYOS_TELEGRAM_BOT_TOKEN")

  if (!/^[0-9]+:[a-zA-Z0-9_-]+$/.test(Redacted.value(token))) return yield* Effect.fail("InvalidToken")

  return HttpClientRequest.post("https://api.telegram.org/bot" + Redacted.value(token) + "/sendMessage").pipe(
    HttpClientRequest.bodyJsonUnsafe({ chat_id: chat, text, link_preview_options: { is_disabled: true } })
  )
})
