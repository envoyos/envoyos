/**
 * Index maintenance against the same application registry as the server.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { AIConfig } from "@envoyos/ai/AIConfig"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { IntegrationsConfig } from "@envoyos/integrations/IntegrationsConfig"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import { platformVersion } from "@envoyos/protocol/Version"
import { searchCommand } from "@envoyos/search/Command"
import { SearchConfig } from "@envoyos/search/SearchConfig"
import { ConfigProvider, Effect, Layer } from "effect"
import { Command } from "effect/cli"

import { serverConfig } from "./config/ServerConfig.ts"
import { searchEmbedder } from "./modules/ai/SearchEmbedder.ts"
import { rebuildSources } from "./modules/workspace/InstalledSearch.ts"

serverConfig.pipe(
  Effect.flatMap((config) =>
    searchCommand(rebuildSources(config.apps.map((a) => a.id))).pipe(Command.run({ version: platformVersion }))
  ),
  Effect.provide(searchEmbedder.pipe(Layer.provideMerge([Database.layer, Credentials.optionalLayer]))),
  Effect.provide([AIConfig.layer, IntegrationsConfig.layer, SearchConfig.layer]),
  // 10A-C compile fix: core HTTP callers require the outbound client.
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv()), OutboundHttp.layer]),
  NodeRuntime.runMain
)
