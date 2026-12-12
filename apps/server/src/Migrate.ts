/**
 * Application migration entry point for the privileged migrator.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { executeMigrations } from "@envoyos/database/migrations/Command"
import { ConfigProvider, Effect } from "effect"

executeMigrations("migrate").pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
