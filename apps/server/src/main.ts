import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Database } from "@envoyos/database/Database"
import { ConfigProvider, Effect, Layer, Logger } from "effect"

import { serverConfig } from "./config/ServerConfig.ts"
import { platform } from "./Platform.ts"

serverConfig.pipe(
  Effect.map(platform),
  Layer.unwrap,
  Layer.provide(Database.layer),
  Layer.launch,
  Effect.provide([
    NodeServices.layer,
    ConfigProvider.layer(ConfigProvider.fromEnv()),
    Logger.layer([Logger.consoleJson])
  ]),
  NodeRuntime.runMain
)
