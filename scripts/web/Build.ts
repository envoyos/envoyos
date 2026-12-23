/**
 * Build the standalone system hosts and enforce their budgets. `WEB_PREVIEW=1` also ships each app's preview, which
 * release images leave out.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { Config, Effect } from "effect"

import { buildSystem } from "./System.ts"

const program = Effect.gen(function*() {
  const preview = yield* Config.Boolean("WEB_PREVIEW").pipe(Config.withDefault(false))

  yield* buildSystem({ preview, enforce: true })
})

NodeRuntime.runMain(program.pipe(Effect.provide(NodeServices.layer)))
