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
import { Config, Effect, Layer, Ref, Schema } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { createServer } from "node:http"

import type { ServerConfig } from "./config/ServerConfig.ts"
import { searchEmbedder } from "./modules/ai/SearchEmbedder.ts"
import { Items } from "./modules/fixtures/Items.ts"
import { identityRoutes } from "./modules/identity/http.ts"
import { endpoint } from "./modules/mcp/Http.ts"
import { applicationStorage } from "./modules/processing/Uploads.ts"
import { workerDispatch } from "./modules/workflows/Availability.ts"
import { ingress } from "./platform/http/Ingress.ts"
import { apiRoutes } from "./roles/Api.ts"

/** @internal */
export const idleTimeout = Config.schema(
  Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 600000 })),
  "HTTP_IDLE_TIMEOUT_MS"
).pipe(Config.withDefault(30000))

const healthy = HttpServerResponse.jsonUnsafe({ ok: true }, { headers: { "cache-control": "no-store" } })

/**
 * Builds the HTTP routes and ingress policy without opening a socket.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const routes = (config: ServerConfig, readiness: Effect.Effect<boolean>, workers = workerDispatch()) =>
  Layer.mergeAll(
    apiRoutes(config, workers),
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
export const platform = <E = never, R = never>(
  config: ServerConfig,
  product: Layer.Layer<never, E, R> = Layer.empty,
  workers = workerDispatch()
) =>
  Layer.unwrap(Effect.gen(function*() {
    const db = yield* Database
    const ready = yield* Ref.make(false)
    const timeout = Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 600000 }))
    const requestTimeout = yield* Config.schema(timeout, "HTTP_REQUEST_TIMEOUT_MS").pipe(Config.withDefault(15000))
    const headersTimeout = yield* Config.schema(
      Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: requestTimeout })),
      "HTTP_HEADERS_TIMEOUT_MS"
    ).pipe(Config.withDefault(Math.min(10000, requestTimeout)))
    const idle = yield* idleTimeout
    const drain = yield* Config.schema(timeout, "HTTP_DRAIN_TIMEOUT_MS").pipe(Config.withDefault(5000))
    const probe = yield* Config.schema(timeout, "HTTP_READY_TIMEOUT_MS").pipe(Config.withDefault(1000))

    const readiness = Effect.gen(function*() {
      if (!(yield* Ref.get(ready))) return false

      return yield* db.select({ id: idempotency.resultId }).from(idempotency).limit(0).pipe(
        Effect.timeout(probe),
        Effect.isSuccess
      )
    })

    return HttpRouter.serve(Layer.merge(routes(config, readiness, workers), product), {
      disableLogger: true,
      disableListenLog: true
    }).pipe(
      Layer.provide([Items.layer, applicationStorage, ReadCache.layer, searchEmbedder]),
      Layer.provide(NodeHttpServer.layer(() => {
        const server = createServer({ requestTimeout, headersTimeout })
        server.setTimeout(idle)
        return server
      }, { port: config.port, host: config.bind, gracefulShutdownTimeout: drain })),
      Layer.tap(() => Effect.gen(function*() {
        yield* Effect.addFinalizer(() =>
          Ref.set(ready, false).pipe(
            Effect.andThen(workers.close),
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
