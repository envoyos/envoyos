/**
 * Index maintenance against the same application registry as the server.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { platformVersion } from "@envoyos/protocol/Version"
import { searchCommand } from "@envoyos/search/Command"
import { ConfigProvider, Effect } from "effect"
import { Command } from "effect/cli"

import { serverConfig } from "./config/ServerConfig.ts"
import { rebuildSources } from "./modules/workspace/InstalledSearch.ts"

serverConfig.pipe(
  Effect.flatMap((config) =>
    searchCommand(rebuildSources(config.apps.map((a) => a.id))).pipe(Command.run({ version: platformVersion }))
  ),
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
