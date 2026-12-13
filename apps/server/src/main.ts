/**
 * Server entry point with scoped database, storage and logging services.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { deploymentProvider } from "@envoyos/protocol/InstallationConfig"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ErrorReporter } from "@envoyos/telemetry/errors/Reporter"
import { telemetry } from "@envoyos/telemetry/Telemetry"
import { ConfigProvider, Effect, Layer } from "effect"

import { serverConfig } from "./config/ServerConfig.ts"
import { localTools } from "./modules/ai/LocalTools.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { applicationStorage } from "./modules/processing/Uploads.ts"
import { execute, tick } from "./modules/workflows/Dispatcher.ts"
import { runtime } from "./Runtime.ts"

serverConfig.pipe(
  Effect.flatMap((config) =>
    Effect.map(
      StorageProvider,
      (storage) =>
        runtime(config, { tick: tick(config), execute: execute(config, storage) }).pipe(
          Layer.provide(ErrorReporter.layer(config.revision)),
          Layer.provide(telemetry(config))
        )
    )
  ),
  Layer.unwrap,
  Layer.provide([localTools, Database.layer, Credentials.optionalLayer, applicationStorage, LiveUpdates.layer]),
  Layer.launch,
  Effect.provide([
    NodeServices.layer,
    ConfigProvider.layer(deploymentProvider())
  ]),
  NodeRuntime.runMain
)
