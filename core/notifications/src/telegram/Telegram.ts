/**
 * The Telegram chat adapter and the webhook or polling layer that feeds it updates.
 * @stability unstable
 * @since 0.0.1
 */
import * as TelegramChat from "@effect/chat-telegram/TelegramChat"
import { Effect, Layer, type Redacted, Schedule } from "effect"
import { Chat, type ChatAdapter, type ChatInteraction } from "effect/chat"
import { Singleton } from "effect/cluster"
import type { HttpClient } from "effect/http"

import { TelegramConfig } from "./TelegramConfig.ts"
import { TelegramError } from "./TelegramError.ts"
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
export const TelegramChatLive: Layer.Layer<
  Chat.Chat | ChatAdapter.Registry,
  never,
  HttpClient.HttpClient | TelegramConfig
> = Layer
  .unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (config.token === undefined) return Layer.empty

    return adapterOf(config.token).pipe(
      Layer.catch(() => Layer.effectDiscard(Effect.logError("Telegram adapter unavailable")))
    )
  })).pipe(
    Layer.provideMerge(Chat.layer)
  )

/**
 * Serves Telegram updates on the callback path and registers the webhook and command menu, retrying each minute.
 * Empty without a token or outside production. Fails when a production bot has no webhook secret.
 * @internal
 */
export const telegramWebhook = <D extends ChatInteraction.Definition>(
  commands: ChatInteraction.Group<D>,
  origin: string
) =>
  Layer.unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (!config.token || config.environment !== "production") return Layer.empty

    const secretToken = config.webhookSecret
    if (secretToken === undefined) {
      return yield* new TelegramError({ reason: "WebhookSecretMissing" })
    }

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
  }))

/**
 * Polls Telegram for updates from one scheduler runner and sets the command menu. Empty without a token or outside
 * development.
 * @internal
 */
export const telegramPolling = <D extends ChatInteraction.Definition>(commands: ChatInteraction.Group<D>) =>
  Layer.unwrap(Effect.gen(function*() {
    const config = yield* TelegramConfig
    if (config.token === undefined || config.environment !== "development") return Layer.empty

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
  }))
