import { NodeRuntime } from "@effect/platform-node"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServer } from "effect/http"
import { serverConfig } from "./config/ServerConfig.ts"
import { serve } from "./Platform.ts"
import { ingress } from "./platform/http/Ingress.ts"
import { apiRoutes } from "./roles/Api.ts"

Effect.gen(function*() {
  const config = yield* Effect.try(() => serverConfig(process.env))
  const api = yield* Effect.acquireRelease(
    Effect.sync(() =>
      HttpRouter.toWebHandler(apiRoutes(config.apps, config.revision).pipe(Layer.provide(HttpServer.layerServices)), {
        disableLogger: true
      })
    ),
    (router) => Effect.promise(() => router.dispose())
  )
  yield* Effect.tryPromise(() => api.ready())
  return yield* serve(config, ingress(config, api.handler))
}).pipe(Effect.scoped, NodeRuntime.runMain)
