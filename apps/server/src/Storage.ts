/**
 * Storage maintenance command entry point.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { platformVersion } from "@envoyos/protocol/Version"
import { storage } from "@envoyos/storage/maintenance/Command"
import { ConfigProvider, Effect } from "effect"
import { Command } from "effect/cli"

storage.pipe(
  Command.run({ version: platformVersion }),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
