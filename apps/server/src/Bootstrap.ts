import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { printBootstrap } from "@envoyos/identity/passkeys/Bootstrap"
import { ConfigProvider, Effect } from "effect"

printBootstrap.pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
