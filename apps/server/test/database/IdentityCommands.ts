import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { identity } from "@envoyos/api/Api"
import { Credentials } from "@envoyos/identity/Credentials"
import { ConfigProvider, Effect, Layer } from "effect"
import { HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { commands } from "../../src/modules/identity/Commands.ts"
import { domain } from "../fixtures/Applications.ts"
import { Postgres } from "../setup/Postgres.ts"

/** Serves the identity commands on the Home origin and returns a JSON poster for them. */
export const identityCommands = Effect.fnUntraced(function*(settings: Readonly<Record<string, string>> = {}) {
  const { runtime } = yield* Postgres
  const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, ...settings }))
  const config = yield* serverConfig.pipe(Effect.provide(environment))

  const server = HttpRouter.serve(
    HttpApiBuilder.layer(HttpApi.make("workspace").add(identity)).pipe(Layer.provide(commands(config))),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
    Layer.provideMerge(runtime),
    Layer.provide([environment, Credentials.optionalLayer.pipe(Layer.provide(NodeServices.layer))])
  )
  // The Node client sends the Home host header that the commands check. The fetch client replaces it.
  const context = yield* Layer.build(Layer.merge(server, NodeHttpClient.layerNodeHttp))
  const client = yield* Effect.provide(HttpServer.makeTestClient, context)

  return (operation: string, body: object, cookie?: string) =>
    client.execute(
      HttpClientRequest.post("/identity/" + operation, {
        headers: { host: domain, origin: "https://" + domain, ...(cookie === undefined ? {} : { cookie }) }
      }).pipe(HttpClientRequest.bodyJsonUnsafe(body))
    )
})
