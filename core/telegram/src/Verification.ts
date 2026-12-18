/**
 * Check the current bot, registered callback and intended private chat without sending messages.
 * @stability unstable
 * @since 0.0.1
 */
import * as TelegramBotApi from "@effect/chat-telegram/TelegramBotApi"
import { Config, Effect, Schema } from "effect"
import { FetchHttpClient } from "effect/http"

import { TelegramConfig } from "./TelegramConfig.ts"

/** @internal */
export const callbackPath = "/integrations/telegram/updates"

const identity = Schema.Struct({ id: Schema.Int, username: Schema.NonEmptyString, is_bot: Schema.Literal(true) })
const webhook = Schema.Struct({ url: Schema.String })
const chat = Schema.Struct({ id: Schema.Int, type: Schema.Literal("private") })

/** @internal */
export const verifyBot = Effect.fn("Telegram.verifyBot")(
  function*(origin: string, target?: { chatId: string; telegramUserId: string }) {
    const { token, username } = yield* TelegramConfig
    if (!token || !username) return "unconfigured" as const
    const api = yield* TelegramBotApi.make({ token })
    const me = yield* api.call("getMe", {}, { retry: false })
    if (
      !Schema.is(identity)(me) || me.username.toLowerCase() !== username.toLowerCase() || String(me.id) !== api.botId
    ) return "identity" as const

    const production = (yield* Config.String("ENVIRONMENT").pipe(Config.withDefault("production"))) === "production"
    const info = yield* api.call("getWebhookInfo", {}, { retry: false })
    if (!Schema.is(webhook)(info) || info.url !== (production ? origin + callbackPath : "")) return "callback" as const
    if (!target) return "unlinked" as const

    const id = target.chatId.split("/")[0]
    const current = yield* api.call("getChat", { chat_id: id }, { retry: false })
    if (!Schema.is(chat)(current) || String(current.id) !== id || id !== target.telegramUserId) return "chat" as const
    return "ready" as const
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout("8 seconds"),
  Effect.catch(() => Effect.succeed("unavailable" as const))
)
