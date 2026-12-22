/**
 * Builds the server's HTTP app with test services and settings.
 */
import { NodeHttpClient, NodeHttpServer, NodeServices } from "@effect/platform-node"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { RelyingParty } from "@envoyos/identity/passkeys/WebAuthn"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { ConfigProvider, Effect, Layer } from "effect"
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http"
import { createServer } from "node:http"

import { serverConfig } from "../../src/config/ServerConfig.ts"
import { settings as serverSettings } from "../../src/config/Settings.ts"
import { searchEmbedder } from "../../src/modules/ai/SearchEmbedder.ts"
import { Items } from "../../src/modules/fixtures/Items.ts"
import { fixtureSources } from "../../src/modules/fixtures/Sources.ts"
import { AccessRevocations } from "../../src/modules/identity/AccessRevocations.ts"
import { LiveUpdates } from "../../src/modules/live/LiveUpdates.ts"
import { InstalledWindows } from "../../src/modules/telemetry/Installed.ts"
import { ProviderSuccesses } from "../../src/modules/workspace/Infrastructure.ts"
import { routes } from "../../src/Platform.ts"
import { domain } from "../fixtures/Applications.ts"
import { configs } from "../fixtures/ServerServices.ts"

export const http = Effect.fnUntraced(
  function*(
    disabled = "",
    items: Items["Service"] = { create: () => Effect.die("Unexpected database write") },
    role: "all" | "recovery" = "all",
    settings: {
      OS_HOME_SUBDOMAIN?: string
      HTTPS_PORT?: string
      RATE_LIMIT_READ_RPM?: string
      RATE_LIMIT_CLIENT?: string
      RATE_LIMIT_TRUSTED_HOPS?: string
      RATE_LIMIT_WEBHOOKS_RPM?: string
      RATE_LIMIT_SECURITY_RPM?: string
      RATE_LIMIT_TELEMETRY_RPM?: string
      RATE_LIMIT_PROVIDER?: string
      HTTP_BODY_BUDGET_BYTES?: string
      FIXTURES?: string
      OS_DEVELOPER_TOOLS?: string
    } = {}
  ) {
    const environment = ConfigProvider.layer(ConfigProvider.fromUnknown({
      DOMAIN: domain,
      ROLE: role,
      FIXTURES: "true",
      REVISION: "test-release",
      DISABLED: disabled,
      ...settings
    }))
    const config = yield* serverConfig.pipe(Effect.provide(environment))

    const server = NodeHttpServer.layer(() => createServer(), { port: 0, host: "127.0.0.1" })
    const live = HttpRouter.serve(routes(config, Effect.succeed(true)), { disableListenLog: true, disableLogger: true })
      .pipe(
        Layer.provide(searchEmbedder),
        Layer.provide([
          environment,
          config.fixtures ? fixtureSources : Layer.empty,
          Layer.succeed(Items, items),
          Credentials.optionalLayer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer])),
          LiveUpdates.layer.pipe(Layer.provide(NodeServices.layer)),
          AccessRevocations.layer,
          ReadCache.layer.pipe(Layer.provide(NodeServices.layer)),
          StorageProvider.layer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer, environment])),
          NodeServices.layer,
          FetchHttpClient.layer,
          Layer.merge(RelyingParty.layer, Layer.fresh(configs)).pipe(
            Layer.provide(environment)
          ),
          Database.layer.pipe(
            Layer.provide([
              NodeServices.layer,
              ConfigProvider.layer(
                ConfigProvider.fromUnknown({ DATABASE_URL: "postgres://unused@localhost:1/unused" })
              )
            ])
          )
        ]),
        // Fresh, so each call reads its own settings instead of a memoized earlier build.
        Layer.provide(
          Layer.fresh(Layer.mergeAll(serverSettings, InstalledWindows.layer, ProviderSuccesses.layer)).pipe(
            Layer.provide(environment)
          )
        ),
        Layer.provideMerge(server)
      )

    const context = yield* Layer.build(Layer.merge(live, NodeHttpClient.layerNodeHttp))
    return yield* Effect.provide(HttpServer.makeTestClient, context)
  }
)
