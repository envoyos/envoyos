import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { Items } from "../../src/modules/fixtures/Items.ts"
import { LiveUpdates } from "../../src/modules/live/LiveUpdates.ts"
import { routes } from "../../src/Platform.ts"

import { domain } from "../fixtures/Applications.ts"

export const http = Effect.fnUntraced(
  function*(
    disabled = "",
    items: Items["Service"] = { create: () => Effect.die("Unexpected database write") },
    role: "all" | "recovery" = "all"
  ) {
    const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({
      ENVOYOS_DOMAIN: domain,
      ENVOYOS_ROLE: role,
      ENVOYOS_FIXTURES: "true",
      ENVOYOS_TIDE_EXTENSION_ORIGIN: "chrome-extension://" + "a".repeat(32),
      ENVOYOS_REVISION: "test-release",
      ENVOYOS_DISABLED: disabled
    }))
    const config = yield* serverConfig.pipe(Effect.provide(environment))

    const server = NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })
    const live = HttpRouter.serve(routes(config, Effect.succeed(true)), { disableListenLog: true, disableLogger: true })
      .pipe(
        Layer.provide([
          environment,
          Layer.succeed(Items, items),
          Credentials.optionalLayer.pipe(Layer.provide(NodeServices.layer)),
          LiveUpdates.layer.pipe(Layer.provide(NodeServices.layer)),
          ReadCache.layer.pipe(Layer.provide(NodeServices.layer)),
          StorageProvider.layer.pipe(Layer.provide(NodeServices.layer)),
          NodeServices.layer,
          Database.layer.pipe(
            Layer.provide([
              NodeServices.layer,
              ConfigProvider.layer(
                ConfigProvider.fromUnknown({ ENVOYOS_DATABASE_URL: "postgres://localhost:1/unused" })
              )
            ])
          )
        ]),
        Layer.provideMerge(server)
      )

    const context = yield* Layer.build(Layer.merge(live, NodeHttpClient.layerNodeHttp))
    return yield* Effect.provide(HttpServer.makeTestClient, context)
  }
)
