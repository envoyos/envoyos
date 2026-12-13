import * as TelegramChat from "@effect/chat-telegram/TelegramChat"
import { Config } from "effect"
import * as Chat from "effect/chat/Chat"
import type * as ChatAdapter from "effect/chat/ChatAdapter"
import * as ChatHandler from "effect/chat/ChatHandler"
import type * as ChatInteraction from "effect/chat/ChatInteraction"
import * as Singleton from "effect/cluster/Singleton"
import * as Effect from "effect/Effect"
import type * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import type * as Redacted from "effect/Redacted"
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

// Model turns can exceed Telegram's acceptance deadline. Keep them alive under the
// transport's scope so Telegram doesn't redeliver the same prompt while it streams.
const messageDelivery = Layer.effect(
  ChatHandler.ChatHandler,
  Effect.gen(function*() {
    const incoming = yield* ChatHandler.ChatHandler
    const scope = yield* Effect.scope
    return ChatHandler.ChatHandler.of({
      handle: (event) =>
        incoming.handle(event).pipe(
          Effect.onError((cause) => Effect.logError("Could not answer a Telegram message", cause)),
          Effect.forkIn(scope),
          Effect.asVoid
        )
    })
  })
)

const environment = Config.Literals(["development", "production"], "ENVOYOS_ENVIRONMENT").pipe(
  Config.withDefault("production")
)
const path = "/integrations/telegram/updates"

/** @internal */
export const telegramWebhook = <D extends ChatInteraction.Definition>(
  commands: ChatInteraction.Group<D>,
  origin: string
) =>
  Layer.unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (!config.token || (yield* environment) !== "production") return Layer.empty
    const secretToken = yield* Config.Redacted("ENVOYOS_TELEGRAM_WEBHOOK_SECRET")
    const register = Layer.effectDiscard(Effect.gen(function*() {
      yield* TelegramChat.setWebhook({ url: origin + path, secretToken })
      yield* TelegramChat.setCommands(commands)
    }))
    return Layer.merge(TelegramChat.layerWebhook({ path, secretToken }).pipe(Layer.provide(messageDelivery)), register)
      .pipe(
        Layer.provide(adapterOf(config.token))
      )
  })).pipe(Layer.provide(TelegramConfig.layer))

/** @internal */
export const telegramPolling = <D extends ChatInteraction.Definition>(commands: ChatInteraction.Group<D>) =>
  Layer.unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (config.token === undefined || (yield* environment) !== "development") return Layer.empty
    return Singleton.make(
      "envoyos.telegram.updates",
      Effect.gen(function*() {
        // A bot with a production webhook rejects polling. Leave its command menu alone.
        yield* Layer.build(TelegramChat.layerPolling().pipe(Layer.provide(messageDelivery)))
        yield* TelegramChat.setCommands(commands).pipe(
          Effect.catch((error) => Effect.logWarning("Telegram's command menu couldn't be set", error))
        )
        yield* Effect.logInfo("Telegram: polling for updates")
        return yield* Effect.never
      }).pipe(Effect.catch((error) => Effect.logError("Telegram polling couldn't start", error))),
      { shardGroup: "scheduler" }
    ).pipe(Layer.provide(adapterOf(config.token)))
  })).pipe(Layer.provide(TelegramConfig.layer))
