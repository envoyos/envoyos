import * as TelegramChat from "@effect/chat-telegram/TelegramChat"
import { Config, Schedule } from "effect"
import * as Chat from "effect/chat/Chat"
import type * as ChatAdapter from "effect/chat/ChatAdapter"
import type * as ChatInteraction from "effect/chat/ChatInteraction"
import * as Singleton from "effect/cluster/Singleton"
import * as Effect from "effect/Effect"
import type * as HttpClient from "effect/http/HttpClient"
import * as Layer from "effect/Layer"
import type * as Redacted from "effect/Redacted"
import { TelegramConfig } from "./TelegramConfig.ts"
import { callbackPath as path } from "./Verification.ts"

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
      Layer.catch(() => Layer.effectDiscard(Effect.logError("Telegram adapter unavailable")))
    )
  })).pipe(
    Layer.provideMerge(Chat.layer),
    Layer.provide(TelegramConfig.layer),
    Layer.orDie
  )

const environment = Config.Literals(["development", "production"], "ENVIRONMENT").pipe(
  Config.withDefault("production")
)

/** @internal */
export const telegramWebhook = <D extends ChatInteraction.Definition>(
  commands: ChatInteraction.Group<D>,
  origin: string
) =>
  Layer.unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (!config.token || (yield* environment) !== "production") return Layer.empty
    const secretToken = yield* Config.Redacted("TELEGRAM_WEBHOOK_SECRET")
    const register = Layer.effectDiscard(
      Effect.gen(function*() {
        yield* TelegramChat.setWebhook({ url: origin + path, secretToken })
        yield* TelegramChat.setCommands(commands)
      }).pipe(
        Effect.timeout("15 seconds"),
        Effect.tapError(() => Effect.logWarning("Telegram webhook registration failed")),
        Effect.retry(Schedule.spaced("1 minute")),
        Effect.forkScoped
      )
    )
    return Layer.merge(TelegramChat.layerWebhook({ path, secretToken }), register)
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
      "workspace.telegram.updates",
      Effect.gen(function*() {
        // A bot with a production webhook rejects polling. Leave its command menu alone.
        yield* Layer.build(TelegramChat.layerPolling())
        yield* TelegramChat.setCommands(commands).pipe(
          Effect.catch(() => Effect.logWarning("Telegram command menu unavailable"))
        )
        yield* Effect.logInfo("Telegram: polling for updates")
        return yield* Effect.never
      }).pipe(Effect.catch(() => Effect.logError("Telegram polling unavailable"))),
      { shardGroup: "scheduler" }
    ).pipe(Layer.provide(adapterOf(config.token)))
  })).pipe(Layer.provide(TelegramConfig.layer))
