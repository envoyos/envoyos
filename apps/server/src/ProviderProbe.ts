/**
 * One-shot provider check. Only the signed-in owner's host agent invokes this entry point.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { ConfigurationRequest } from "@envoyos/protocol/HostProviders"
import { Console, Effect, Redacted, Schema, Stdio, Stream } from "effect"

import { changeProvider } from "./config/ProviderChanges.ts"
import { readOverlay } from "./config/ProviderOverlay.ts"

Effect.gen(function*() {
  if (process.argv[2] === "status") return yield* Console.log(JSON.stringify(Redacted.value(yield* readOverlay).status))
  const stdio = yield* Stdio.Stdio
  const input = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ConfigurationRequest), {
    onExcessProperty: "error"
  })(input)
  yield* Console.log(JSON.stringify(yield* changeProvider(request)))
}).pipe(
  Effect.provide(NodeServices.layer),
  Effect.catchCause(() => Effect.fail("Provider check failed.")),
  NodeRuntime.runMain
)
