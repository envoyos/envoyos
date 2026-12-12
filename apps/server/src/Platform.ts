/**
 * HTTP service composition, readiness and graceful shutdown.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { NodeHttpServer } from "@effect/platform-node"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { idempotency } from "@envoyos/database/schema/Idempotency"
import { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import { Effect, Layer, Ref } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import type { ServerConfig } from "./config/ServerConfig.ts"
import { Items } from "./modules/fixtures/Items.ts"
import { identityRoutes } from "./modules/identity/http.ts"
import { endpoint } from "./modules/mcp/Http.ts"
import { ingress } from "./platform/http/Ingress.ts"
import { apiRoutes } from "./roles/Api.ts"

const healthy = HttpServerResponse.jsonUnsafe({ ok: true }, { headers: { "cache-control": "no-store" } })

/**
 * Builds the HTTP routes and ingress policy without opening a socket.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const routes = (config: ServerConfig, readiness: Effect.Effect<boolean>) =>
  Layer.mergeAll(
    apiRoutes(config),
    endpoint(config),
    identityRoutes(config),
    HttpRouter.add("GET", "/health/live", healthy),
    HttpRouter.add(
      "GET",
      "/health/ready",
      readiness.pipe(
        Effect.map((ok) =>
          ok
            ? healthy
            : HttpServerResponse.jsonUnsafe({ ok }, { status: 503, headers: { "cache-control": "no-store" } })
        )
      )
    ),
    ingress(config)
  )

/**
 * Serves requests while the database is ready and drains connections on shutdown.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const platform = <E = never, R = never>(config: ServerConfig, product: Layer.Layer<never, E, R> = Layer.empty) =>
  Layer.unwrap(Effect.gen(function*() {
    const db = yield* Database
    const ready = yield* Ref.make(false)

    const readiness = Effect.gen(function*() {
      if (!(yield* Ref.get(ready))) return false

      return yield* db.select({ id: idempotency.resultId }).from(idempotency).limit(0).pipe(
        Effect.timeout("1 second"),
        Effect.isSuccess
      )
    })

    return HttpRouter.serve(Layer.merge(routes(config, readiness), product), {
      disableLogger: true,
      disableListenLog: true
    }).pipe(
      Layer.provide([Items.layer, StorageProvider.layer, ReadCache.layer]),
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
