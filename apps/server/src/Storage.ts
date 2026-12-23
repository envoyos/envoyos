/**
 * Storage maintenance command entry point.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import * as OutboundHttp from "@envoyos/integrations/OutboundHttp"
import { platformVersion } from "@envoyos/protocol/Version"
import { storage } from "@envoyos/storage/maintenance/Command"
import { Effect, Layer } from "effect"
import { Command } from "effect/cli"

import { providerConfig } from "./config/ProviderOverlay.ts"

storage.pipe(
  Command.run({ version: platformVersion }),
  // 10A-C compile fix: the storage provider requires the outbound client.
  Effect.provide([NodeServices.layer, providerConfig.pipe(Layer.provideMerge(OutboundHttp.layer))]),
  NodeRuntime.runMain
)
