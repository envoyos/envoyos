// The Telegram bot's transport: the Bot API adapter (@effect/chat-telegram) registered in the chat router, and updates
// by long polling (no public URL needed, so the VPS only makes outbound calls) in one singleton, because Telegram
// allows one consumer. Off without `TELEGRAM_BOT_TOKEN`: the router then has no adapter and nothing is sent.
import * as TelegramBotApi from "@effect/chat-telegram/TelegramBotApi"
import * as TelegramChat from "@effect/chat-telegram/TelegramChat"
import * as Chat from "effect/chat/Chat"
import type * as ChatAdapter from "effect/chat/ChatAdapter"
import * as ChatHandler from "effect/chat/ChatHandler"
import * as Singleton from "effect/cluster/Singleton"
import * as Effect from "effect/Effect"
import type * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import type * as Redacted from "effect/Redacted"
import { BotInteractions } from "./Interactions.ts"
import { TelegramConfig } from "./TelegramConfig.ts"

const adapterOf = (token: Redacted.Redacted<string>) =>
  TelegramChat.layer({ token, unverified: { buttons: true, commands: true, files: true } })

/**
 * The chat router, with Telegram's adapter when the bot has a token: what sends every message.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const TelegramChatLive: Layer.Layer<Chat.Chat | ChatAdapter.Registry, never, HttpClient.HttpClient> = Layer
  .unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (config.token === undefined) return Layer.empty
    return adapterOf(config.token).pipe(
      Layer.catch((error) => Layer.effectDiscard(Effect.logError("Telegram's adapter couldn't start", error)))
    )
  })).pipe(
    Layer.provideMerge(Chat.layer),
    Layer.provide(TelegramConfig.layer),
    Layer.orDie
  )

/**
 * Updates from Telegram, by long polling, as a singleton on `control`. It deletes any webhook first and sets the
 * command menu. Needs the bot's handlers (`BotInteractionsLive`, `ChatHandlerLive`).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const TelegramPolling = Layer.unwrap(Effect.gen(function*() {
  const config = yield* TelegramConfig
  if (config.token === undefined) return Layer.empty
  return Singleton.make(
    "tide.telegram.updates",
    Effect.gen(function*() {
      const api = yield* TelegramBotApi.TelegramBotApi
      yield* api.call("deleteWebhook", { drop_pending_updates: false }, { write: true })
      yield* TelegramChat.setCommands(BotInteractions).pipe(
        Effect.catch((error) => Effect.logWarning("Telegram's command menu couldn't be set", error))
      )
      // Polling handles updates serially and retries a message after ten seconds. A model turn can take longer.
      // Accept it once, then stream under the singleton's scope so other chats and buttons stay responsive.
      const scope = yield* Effect.scope
      const incoming = yield* ChatHandler.ChatHandler
      yield* Layer.build(TelegramChat.layerPolling()).pipe(
        Effect.provideService(ChatHandler.ChatHandler, {
          handle: (event) =>
            incoming.handle(event).pipe(
              Effect.onError((cause) => Effect.logError("Could not answer a Telegram message", cause)),
              Effect.forkIn(scope),
              Effect.asVoid
            )
        })
      )
      yield* Effect.logInfo("Telegram: polling for updates")
      return yield* Effect.never
    }).pipe(Effect.catch((error) => Effect.logError("Telegram polling couldn't start", error))),
    { shardGroup: "scheduler" }
  ).pipe(Layer.provide(adapterOf(config.token)))
})).pipe(Layer.provide(TelegramConfig.layer))
