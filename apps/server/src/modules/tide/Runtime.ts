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
import { ControlLive, schedules } from "@envoyos/tide-server/roles/Control"
import { FeaturesLive } from "@envoyos/tide-server/roles/Features"
import { schedulesEnabled } from "@envoyos/tide-server/roles/Schedules"
import { IngestLive, NotifyLive } from "@envoyos/tide-server/roles/Workers"
import { Config, Layer, Schema } from "effect"
import { FetchHttpClient } from "effect/http"
import { tideInvalidation } from "./Invalidation.ts"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { tideCatalogue, TideMcpLive, tideRegistrations } from "../mcp/Tide.ts"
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
    Layer.provideMerge([Database.layer, ObjectStorage.layer, FetchHttpClient.layer, Models.layer]),
    Layer.provideMerge(
      AppConfig.layer(
        "https://" + config.apps.find((entry) => entry.id === "tide")!.host + config.suffix,
        "https://mcp." + config.domain + config.suffix + "/mcp"
      )
    )
  )

const extensionPaths = new Set([
  "/tide/devices/pair",
  "/tide/devices/me",
  "/tide/ingest",
  "/tide/overlay",
  "/tide/ask/conversations",
  "/tide/ask/run",
  "/tide/ask/check"
])

/**
 * Registers Tide on the host's HTTP listener, Postgres pool and execution shards.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.1
 */
export const application = {
  id: "tide",
  telegram: true,
  http: {
    extensionOrigin: Config.schema(
      Schema.String.check(Schema.isPattern(/^chrome-extension:\/\/[a-p]{32}$/)),
      "TIDE_EXTENSION_ORIGIN"
    ).pipe(Config.withDefault("")),
    allowsExtension: (path: string) =>
      extensionPaths.has(path) || /^\/tide\/ask\/conversations\/[^/]+\/angles\/[^/]+\/keep$/.test(path),
    bodyLimit: (path: string, method: string) =>
      path === "/tide/ingest" && method === "POST" ? 8 * 1024 * 1024 : 256 * 1024,
    methods: ["PUT", "PATCH", "DELETE"] as const,
    headers: ["X-Contract-Version"]
  },
  scheduler: { enabled: schedulesEnabled, schedules },
  mcp: { catalogue: tideCatalogue, registrations: tideRegistrations },
  runtime: (config: ServerConfig) => {
    const services = tideServices(config).pipe(Layer.provide(tideInvalidation))
    const bot = Layer.merge(BotInteractionsLive, ChatHandlerLive)

    return {
      routes: Layer.merge(
        ApiRoutes,
        telegramWebhook(BotInteractions, "https://api." + config.domain + config.suffix).pipe(Layer.provide(bot))
      ).pipe(Layer.provide(services)),
      mcpServices: TideMcpLive.pipe(Layer.provide(services)),
      worker: Layer.merge(IngestLive, NotifyLive).pipe(Layer.provide(services)),
      scheduler: Layer.merge(
        ControlLive,
        telegramPolling(BotInteractions).pipe(Layer.provide(bot))
      ).pipe(Layer.provide(services))
    }
  }
}
