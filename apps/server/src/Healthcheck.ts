/**
 * Container readiness probe against the local API port.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpClient, NodeRuntime } from "@effect/platform-node"
import { Config, ConfigProvider, Effect } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

Effect.gen(function*() {
  const port = yield* Config.Port("ENVOYOS_PORT").pipe(Config.withDefault(8080))
  const response = yield* HttpClient.get("http://127.0.0.1:" + port + "/health/ready")

  yield* HttpClientResponse.filterStatusOk(response)
  yield* response.text
}).pipe(
  Effect.provide([NodeHttpClient.layerNodeHttp, ConfigProvider.layer(ConfigProvider.fromEnv())]),
  NodeRuntime.runMain
)
