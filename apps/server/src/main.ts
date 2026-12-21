/**
 * Server entry point with scoped database, storage and logging services.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { TelegramConfig } from "@envoyos/telegram/TelegramConfig"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { telemetry } from "@envoyos/telemetry/Telemetry"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"

import { providerConfig } from "./config/ProviderOverlay.ts"
import { serverConfig } from "./config/ServerConfig.ts"
import { localTools } from "./modules/ai/LocalTools.ts"
import { searchEmbedder } from "./modules/ai/SearchEmbedder.ts"
import { fixtureSources } from "./modules/fixtures/Sources.ts"
import { AccessRevocations } from "./modules/identity/AccessRevocations.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { applicationStorage } from "./modules/processing/Uploads.ts"
import { runtime } from "./Runtime.ts"

// Every outbound request of this process goes through this one client.
// TODO(10A.5): wrap it in the shared HTTP client policy layer (timeouts, retry, tracing) once core provides it.
const outbound = FetchHttpClient.layer

serverConfig.pipe(
  Effect.flatMap((config) =>
    Effect.map(
      StorageProvider,
      (storage) =>
        runtime(config, storage).pipe(
          Layer.provide(ErrorReporter.layer(config.revision)),
          Layer.provide(telemetry(config)),
          Layer.provide(config.fixtures ? fixtureSources : Layer.empty)
        )
    )
  ),
  Layer.unwrap,
  Layer.provide(searchEmbedder),
  Layer.provide([localTools, Database.layer, Credentials.optionalLayer, applicationStorage, LiveUpdates.layer]),
  Layer.provide(ReadCache.layer),
  Layer.provide([AccessRevocations.layer, TelegramConfig.layer, outbound]),
  Layer.launch,
  Effect.provide([
    NodeServices.layer,
    providerConfig
  ]),
  NodeRuntime.runMain
)
