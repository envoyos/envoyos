import { NodeRuntime } from "@effect/platform-node"
import { ConfigProvider, Effect, Layer, Logger } from "effect"

import { serverConfig } from "./config/ServerConfig.ts"
import { platform } from "./Platform.ts"

serverConfig.pipe(
  Effect.map(platform),
  Layer.unwrap,
  Layer.launch,
  Effect.provide([ConfigProvider.layer(ConfigProvider.fromEnv()), Logger.layer([Logger.consoleJson])]),
  NodeRuntime.runMain
)
