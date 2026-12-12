/**
 * Server entry point with scoped database, storage and logging services.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, Layer, Logger } from "effect"

import { serverConfig } from "./config/ServerConfig.ts"
import { localTools } from "./modules/ai/LocalTools.ts"
import { LiveUpdates } from "./modules/live/LiveUpdates.ts"
import { execute, tick } from "./modules/workflows/Dispatcher.ts"
import { runtime } from "./Runtime.ts"

serverConfig.pipe(
  Effect.flatMap((config) =>
    Effect.map(StorageProvider, (storage) => runtime(config, { tick: tick(config), execute: execute(config, storage) }))
  ),
  Layer.unwrap,
  Layer.provide([localTools, Database.layer, Credentials.optionalLayer, StorageProvider.layer, LiveUpdates.layer]),
  Layer.launch,
  Effect.provide([
    NodeServices.layer,
    ConfigProvider.layer(ConfigProvider.fromEnv()),
    Logger.layer([Logger.consoleJson])
  ]),
  NodeRuntime.runMain
)
