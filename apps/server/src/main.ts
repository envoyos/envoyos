/**
 * Server entry point with scoped database, storage and logging services.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { AIConfig } from "@envoyos/ai/AIConfig"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { RelyingParty } from "@envoyos/identity/passkeys/WebAuthn"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import { NotificationsConfig } from "@envoyos/notifications/NotificationsConfig"
import { TelegramConfig } from "@envoyos/notifications/telegram/TelegramConfig"
import { RecoveryConfig } from "@envoyos/recovery/RecoveryConfig"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { telemetry } from "@envoyos/telemetry/Telemetry"
import { Effect, Layer } from "effect"

import { providerConfig } from "./config/ProviderOverlay.ts"
import { serverConfig } from "./config/ServerConfig.ts"
import { settings } from "./config/Settings.ts"
import { localTools } from "./modules/ai/LocalTools.ts"
import { searchEmbedder } from "./modules/ai/SearchEmbedder.ts"
import { fixtureSources } from "./modules/fixtures/Sources.ts"
import { AccessRevocations } from "./modules/identity/AccessRevocations.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { InstalledWindows } from "./modules/telemetry/Installed.ts"
import { ProviderSuccesses } from "./modules/workspace/Infrastructure.ts"
import { applicationStorage } from "./platform/ApplicationStorage.ts"
import { runtime } from "./Runtime.ts"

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
  // Local tools capture the storage settings that `applicationStorage` provides.
  Layer.provide(localTools),
  Layer.provide([Database.layer, Credentials.optionalLayer, applicationStorage, LiveUpdates.layer]),
  Layer.provide(ReadCache.layer),
  // Every outbound request of this process goes through the one policy client.
  Layer.provide([AccessRevocations.layer, OutboundHttp.layer, RelyingParty.layer, TelegramConfig.layer]),
  Layer.provide([settings, InstalledWindows.layer, ProviderSuccesses.layer]),
  Layer.provide([
    AIConfig.layer,
    IntegrationsConfig.layer,
    NotificationsConfig.layer,
    RecoveryConfig.layer,
    SearchConfig.layer
  ]),
  Layer.launch,
  Effect.provide([
    NodeServices.layer,
    providerConfig.pipe(Layer.provide(OutboundHttp.layer))
  ]),
  NodeRuntime.runMain
)
