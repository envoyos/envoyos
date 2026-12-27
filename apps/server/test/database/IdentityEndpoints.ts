import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { Credentials } from "@envoyos/identity/Credentials"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder, HttpApiMiddleware } from "effect/http-api"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { ceremonyRoutes } from "../../src/modules/identity/Ceremony.ts"
import { identityConfirmRoutes, systemConfirmRoutes } from "../../src/modules/identity/Confirm.ts"
import { ownerCeremonyRoutes } from "../../src/modules/identity/Owner.ts"
import { shareRoutes } from "../../src/modules/identity/Shares.ts"
import * as Security from "../../src/platform/http/Security.ts"
import { domain } from "../fixtures/Applications.ts"
import { Postgres } from "../setup/Postgres.ts"

/**
 * Serves the sign-in, confirmation, owner account and share endpoints and returns a JSON poster for them, on Home by
 * default. An operation that starts with a slash is a whole path.
 */
export const identityEndpoints = Effect.fnUntraced(function*(settings: Readonly<Record<string, string>> = {}) {
  const { runtime } = yield* Postgres
  const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({ DOMAIN: domain, ...settings }))
  const config = yield* serverConfig.pipe(Effect.provide(environment))
  const ceremony = ceremonyRoutes(config)
  const account = ownerCeremonyRoutes(config)
  const share = shareRoutes(config)
  const confirm = identityConfirmRoutes(config)
  const systemConfirm = systemConfirmRoutes(config)

  const server = HttpRouter.serve(
    HttpApiBuilder.layer(
      HttpApi.make("workspace").add(ceremony.group, account.group, share.group, confirm.group, systemConfirm.group)
    ).pipe(
      Layer.provide([ceremony.layer, account.layer, share.layer, confirm.layer, systemConfirm.layer]),
      Layer.provide([HttpApiMiddleware.layerProblemDetails(), Security.layer(config)])
    ),
    { disableListenLog: true, disableLogger: true }
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })),
    Layer.provideMerge(runtime),
    Layer.provide([
      environment,
      Credentials.optionalLayer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer]))
    ])
  )
  // The Node client sends the Home host header that the identity gate checks. The fetch client replaces it.
  const context = yield* Layer.build(Layer.merge(server, NodeHttpClient.layerNodeHttp))
  const client = yield* Effect.provide(HttpServer.makeTestClient, context)

  return (
    operation: string,
    body: object,
    cookie?: string,
    host = domain,
    headers: Readonly<Record<string, string>> = {}
  ) =>
    client.execute(
      HttpClientRequest.post(operation.startsWith("/") ? operation : "/identity/" + operation, {
        headers: { host, origin: "https://" + host, ...(cookie === undefined ? {} : { cookie }), ...headers }
      }).pipe(HttpClientRequest.bodyJsonUnsafe(body))
    )
})
