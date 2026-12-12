import { NodeHttpServer } from "@effect/platform-node"
import { Effect, Layer, Ref } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import type { ServerConfig } from "./config/ServerConfig.ts"
import { ingress } from "./platform/http/Ingress.ts"
import { apiRoutes } from "./roles/Api.ts"

const healthy = HttpServerResponse.jsonUnsafe({ ok: true }, { headers: { "cache-control": "no-store" } })

/** @stability unstable */
export const routes = (config: ServerConfig, ready: Ref.Ref<boolean>) =>
  Layer.mergeAll(
    apiRoutes(config.apps, config.revision),
    HttpRouter.add("GET", "/health/live", healthy),
    HttpRouter.add(
      "GET",
      "/health/ready",
      Ref.get(ready).pipe(
        Effect.map((ok) =>
          ok
            ? healthy
            : HttpServerResponse.jsonUnsafe({ ok }, { status: 503, headers: { "cache-control": "no-store" } })
        )
      )
    ),
    ingress(config)
  )

/** @stability unstable */
export const platform = (config: ServerConfig) =>
  Layer.unwrap(Effect.gen(function*() {
    const ready = yield* Ref.make(false)

    return HttpRouter.serve(routes(config, ready), { disableLogger: true, disableListenLog: true }).pipe(
      Layer.provide(NodeHttpServer.layer(() => {
        const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 })
        server.setTimeout(30000)
        return server
      }, { port: config.port, host: config.bind, gracefulShutdownTimeout: "5 seconds" })),
      Layer.tap(() => Effect.gen(function*() {
        yield* Effect.addFinalizer(() =>
          Ref.set(ready, false).pipe(
            Effect.andThen(Effect.logInfo("draining").pipe(Effect.annotateLogs({ ready: false })))
          )
        )

        yield* Ref.set(ready, true)

        yield* Effect.logInfo("ready").pipe(
          Effect.annotateLogs({
            port: config.port,
            role: config.role,
            revision: config.revision,
            applications: config.apps.map((app) => app.id)
          })
        )
      }))
    )
  }))
