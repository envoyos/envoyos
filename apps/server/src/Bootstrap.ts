/**
 * Owner enrollment code issuance for an unclaimed installation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { printBootstrap } from "@envoyos/identity/passkeys/Bootstrap"
import { ConfigProvider, Effect } from "effect"

printBootstrap.pipe(
  Effect.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
