import { NodeHttpClient, NodeHttpServer } from "@effect/platform-node"
import { ConfigProvider, Effect, Layer, Ref } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { routes } from "../../src/Platform.ts"

import { domain } from "../fixtures/Applications.ts"

export const http = Effect.fnUntraced(function*(disabled = "") {
  const config = yield* serverConfig.pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
    ENVOYOS_DOMAIN: domain,
    ENVOYOS_FIXTURES: "true",
    ENVOYOS_REVISION: "test-release",
    ENVOYOS_DISABLED: disabled
  }))))

  const server = NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })
  const ready = yield* Ref.make(true)
  const live = HttpRouter.serve(routes(config, ready), { disableListenLog: true, disableLogger: true }).pipe(
    Layer.provideMerge(server)
  )

  const context = yield* Layer.build(Layer.merge(live, NodeHttpClient.layerNodeHttp))
  return yield* Effect.provide(HttpServer.makeTestClient, context)
})
