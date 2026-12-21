/**
 * One-shot provider check. Only the signed-in owner's host agent invokes this entry point.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { connectValkey } from "@envoyos/cache/CacheConfig"
import { ConfigurationRequest } from "@envoyos/protocol/HostProviders"
import { Cause, Console, Effect, Option, Redacted, Schema, Stdio, Stream } from "effect"
import { FetchHttpClient } from "effect/http"

import { changeProvider } from "./config/ProviderChanges.ts"
import { providerConfig, readOverlay } from "./config/ProviderOverlay.ts"

// The host agent shows one message for any refusal, so the reason only tells a cache outage apart in the logs.
class ProviderProbeError extends Schema.TaggedError<ProviderProbeError>()("ProviderProbeError", {
  reason: Schema.Literals(["CacheUnavailable", "Failed"])
}) {}

Effect.gen(function*() {
  if (process.argv[2] === "cache") {
    const pong = yield* Effect.scoped(
      Effect.flatMap(connectValkey, (client) => Effect.andThen(client.ready, client.send("PING")))
    ).pipe(
      Effect.provide(providerConfig),
      Effect.retry({ times: 3 }),
      Effect.timeout("3 seconds")
    )
    if (pong !== "PONG") return yield* new ProviderProbeError({ reason: "CacheUnavailable" })
    return
  }
  if (process.argv[2] === "status") return yield* Console.log(JSON.stringify(Redacted.value(yield* readOverlay).status))
  const stdio = yield* Stdio.Stdio
  const input = yield* stdio.stdin.pipe(Stream.decodeText(), Stream.mkString)
  const request = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(ConfigurationRequest), {
    onExcessProperty: "error"
  })(input)
  yield* Console.log(JSON.stringify(yield* changeProvider(request)))
}).pipe(
  // TODO(10A.5): wrap the client in the shared HTTP client policy layer once core provides it.
  Effect.provide([NodeServices.layer, FetchHttpClient.layer]),
  // Provider failures can quote submitted credentials, so only this probe's own refusal keeps its reason.
  Effect.catchCause((cause) => {
    const error = Cause.findErrorOption(cause)
    const own = Option.isSome(error) && error.value instanceof ProviderProbeError

    return Effect.fail(own ? error.value : new ProviderProbeError({ reason: "Failed" }))
  }),
  NodeRuntime.runMain
)
