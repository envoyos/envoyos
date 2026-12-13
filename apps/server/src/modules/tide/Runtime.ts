import { TelegramChatLive, telegramPolling, telegramWebhook } from "@envoyos/telegram/Telegram"
import { AppConfig } from "@envoyos/tide-server/config/AppConfig"
import { BotInteractionsLive } from "@envoyos/tide-server/modules/telegram/Bot"
import { ChatHandlerLive } from "@envoyos/tide-server/modules/telegram/Chat"
import { BotInteractions } from "@envoyos/tide-server/modules/telegram/Interactions"
import { Database } from "@envoyos/tide-server/platform/db/Database"
import { Idempotency } from "@envoyos/tide-server/platform/http/Idempotency"
import { Models } from "@envoyos/tide-server/platform/models/Models"
import { RateLimiterLive } from "@envoyos/tide-server/platform/ratelimit/RateLimits"
import { ObjectStorage } from "@envoyos/tide-server/platform/storage/ObjectStorage"
import { ApiRoutes } from "@envoyos/tide-server/roles/Api"
import { ControlLive } from "@envoyos/tide-server/roles/Control"
import { FeaturesLive } from "@envoyos/tide-server/roles/Features"
import { IngestLive, NotifyLive } from "@envoyos/tide-server/roles/Workers"
import { Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { tideInvalidation } from "./Invalidation.ts"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { platform } from "../../Platform.ts"
import { TideMcpLive } from "../mcp/Tide.ts"
import { tideAccess } from "./Access.ts"

/**
 * Provides the same product services to HTTP, MCP and background execution.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.1
 */
export const tideServices = (config: ServerConfig) =>
  FeaturesLive.pipe(
    Layer.provideMerge(TelegramChatLive),
    Layer.provideMerge([RateLimiterLive, Idempotency.layer, tideAccess(config)]),
    Layer.provideMerge([Database.layer, ObjectStorage.layer, FetchHttpClient.layer, Models.layerFromEnv]),
    Layer.provideMerge(AppConfig.layer("https://tide." + config.domain + config.suffix))
  )

/**
 * Registers Tide on the host's HTTP listener, Postgres pool and execution shards.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.1
 */
export const tide = (config: ServerConfig) => {
  const { role } = config

  return Layer.mergeAll(
    role === "api" || role === "all"
      ? platform(
        config,
        Layer.merge(
          ApiRoutes,
          telegramWebhook(BotInteractions, "https://api." + config.domain + config.suffix).pipe(
            Layer.provide([BotInteractionsLive, ChatHandlerLive])
          )
        )
      ).pipe(Layer.provide(TideMcpLive))
      : Layer.empty,
    role === "worker" || role === "all" ? Layer.merge(IngestLive, NotifyLive) : Layer.empty,
    role === "scheduler" || role === "all"
      ? Layer.merge(
        ControlLive,
        telegramPolling(BotInteractions).pipe(Layer.provide([BotInteractionsLive, ChatHandlerLive]))
      )
      : Layer.empty
  ).pipe(Layer.provide(tideServices(config)), Layer.provide(tideInvalidation))
}
