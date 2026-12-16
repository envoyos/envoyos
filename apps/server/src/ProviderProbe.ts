/**
 * One-shot provider check. Only the signed-in owner's host agent invokes this entry point.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { ProviderRequest } from "@envoyos/protocol/HostProviders"
import { Console, Effect, Schema, Stdio, Stream } from "effect"
import { changeProvider } from "./config/ProviderChanges.ts"

Effect.gen(function*() {
  const stdio = yield* Stdio.Stdio
  const input = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ProviderRequest), {
    onExcessProperty: "error"
  })(input)
  yield* Console.log(JSON.stringify(yield* changeProvider(request)))
}).pipe(
  Effect.provide(NodeServices.layer),
  Effect.catchCause(() => Effect.fail("Provider check failed.")),
  NodeRuntime.runMain
)
