import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { executeMigrations } from "@envoyos/database/migrations/Command"
import { ConfigProvider, Effect } from "effect"

executeMigrations("migrate").pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
