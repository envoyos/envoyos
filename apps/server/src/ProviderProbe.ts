/**
 * One-shot provider check. Only the signed-in owner's host agent invokes this entry point.
 * @stability unstable
 * @since 0.0.1
 */
import { NodeRuntime, NodeServices } from "@effect/platform-node"
import { connectValkey } from "@envoyos/cache/CacheConfig"
import { ConfigurationRequest } from "@envoyos/protocol/HostProviders"
import { Console, Effect, Redacted, Schema, Stdio, Stream } from "effect"
import { FetchHttpClient } from "effect/http"

import { changeProvider } from "./config/ProviderChanges.ts"
import { providerConfig, readOverlay } from "./config/ProviderOverlay.ts"

Effect.gen(function*() {
  if (process.argv[2] === "cache") {
    const pong = yield* Effect.scoped(
      Effect.flatMap(connectValkey, (client) => Effect.andThen(client.ready, client.send("PING")))
    ).pipe(
      Effect.provide(providerConfig),
      Effect.retry({ times: 3 }),
      Effect.timeout("3 seconds")
    )
    if (pong !== "PONG") return yield* Effect.fail("Cache unavailable.")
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
  Effect.provide([NodeServices.layer, FetchHttpClient.layer]),
  Effect.catchCause(() => Effect.fail("Provider check failed.")),
  NodeRuntime.runMain
)
