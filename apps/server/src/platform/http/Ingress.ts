/**
 * Request admission, origin checks and trace correlation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications } from "@envoyos/fixture-contract/Applications"
import { apiPolicy, referencePolicy } from "@envoyos/protocol/SecurityPolicy"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { httpLog } from "@envoyos/telemetry/LogPolicy"
import { observeHttp } from "@envoyos/telemetry/Telemetry"
import { ByteSize, Cause, Clock, Config, Effect, Option, Ref, Result, Schema, Semaphore } from "effect"
import { HttpIncomingMessage, HttpRouter, HttpServerError, HttpServerRequest, HttpServerResponse } from "effect/http"
import { HttpApiError } from "effect/http-api"
import { randomUUID } from "node:crypto"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { admissionLayer, clientKey } from "../ratelimit/Admission.ts"
import { RateClient } from "../ratelimit/Sensitive.ts"
import { bodyAdmission } from "./Body.ts"
import { origins } from "./Origin.ts"
import { RequestId } from "./RequestId.ts"

/**
 * Applies process-wide request limits and safe response headers before routing.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ingress = (config: ServerConfig) =>
  HttpRouter.middleware(
    Effect.gen(function*() {
      const allowed = origins(config)
      const home = new URL(config.branding.origins.home).host
      const summary = yield* httpLog
      const concurrency = yield* Config.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 4096 })),
        "HTTP_MAX_CONCURRENCY"
      ).pipe(Config.withDefault(64))
      const bodyBudget = yield* Config.schema(
        Schema.Int.check(Schema.isBetween({ minimum: 1024 * 1024, maximum: 1024 * 1024 * 1024 })),
        "HTTP_BODY_BUDGET_BYTES"
      ).pipe(Config.withDefault(64 * 1024 * 1024))
      // Parked installed workers cannot consume the owner's interactive admission budget.
      const workers = yield* Semaphore.make(128)
      const permits = yield* Semaphore.make(concurrency)
      // Bytes that admitted request bodies may occupy at once, across every route.
      const bodies = yield* Semaphore.make(bodyBudget)
      const identify = yield* clientKey
      const localDevelopment = config.fixtures && config.domain.endsWith(".localhost")
      const admit = yield* admissionLayer(localDevelopment)
      // Local demo traffic has its own budget so it cannot exhaust the owner’s write quota.
      const demos = localDevelopment
        ? new Set(fixtureApplications(config.domain).map(({ id }) => id))
        : undefined

      const known = new Set([
        "/docs",
        "/mcp",
        "/openapi.json",
        "/system/status",
        "/system/applications",
        ...config.apps.flatMap(({ id }) => ["/" + id + "/example", "/" + id + "/items"])
      ])

      return (route) =>
        Effect.gen(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest
          const path = request.url.split("?")[0]
          if (path === "/health/live" || path === "/health/ready") return yield* route

          if (config.role === "recovery") {
            const allowedPath = request.method === "GET"
              ? path === "/public/owner.json" || path?.startsWith("/public/branding/")
              : request.method === "POST" && path === "/identity/password"

            if (!allowedPath || request.headers.host !== home) {
              return HttpServerResponse.empty({ status: 404 })
            }
          }

          const start = yield* Clock.currentTimeMillis
          const requestId = randomUUID()
          const span = Option.getOrUndefined(yield* Effect.currentSpan.pipe(Effect.option))
          const traceId = span?.traceId ?? randomUUID()
          const prefix = path.split("/")[1]
          const app = config.apps.find(({ id }) => id === prefix)?.id ?? "system"
          const { host, origin } = request.headers
          const method = request.method

          span?.attribute("app", app)
          span?.attribute("requestId", requestId)

          const fallback = known.has(path)
            ? path
            : path.startsWith("/system/applications/")
            ? "/system/applications/:id"
            : path.startsWith("/identity/")
            ? "/identity/:operation"
            : /^(?:\/[a-z0-9-]+)?\/storage\//.test(path)
            ? "/storage"
            : /^\/[a-z0-9-]+\/settings\//.test(path) ?
            "/settings/:key"
            : /^\/[a-z0-9-]+\/search(?:\/|$)/.test(path) ?
            "/search"
            : path.startsWith("/worker/") ?
            "/worker/:operation"
            : /^\/[a-z0-9-]+\/(jobs|runs|machines|schedules|approvals)(\/|$)/.test(path) ?
            "/workflows/" + path.split("/")[2]
            : "unmatched"

          const reject = (status: number, _tag: string) =>
            HttpServerResponse.jsonUnsafe({ _tag, requestId }, { status })
          const cors = /^\/[a-zA-Z0-9./_-]*$/.test(path) && !path.includes("..") && !path.includes("//")
            ? allowed(host, path, origin, request.url)
            : "denied"
          const trusted = cors !== "denied"

          const dispatch = Effect.gen(function*() {
            if (!trusted) {
              return reject(403, "Forbidden")
            }

            const client = identify(request)
            const admitted = yield* Effect.result(admit(method, path, start, client, demos?.has(app)))
            if (Result.isFailure(admitted)) {
              yield* Effect.logWarning("admission-unavailable", admitted.failure.cause)
              return HttpServerResponse.setHeader(reject(503, "Unavailable"), "retry-after", "1")
            }

            const retry = admitted.success
            if (retry) return HttpServerResponse.setHeader(reject(429, "RateLimited"), "retry-after", String(retry))

            if (method === "OPTIONS") {
              return HttpServerResponse.empty({
                status: 204,
                headers: {
                  "access-control-allow-methods": path === "/public/files" ? "GET, PUT" : "GET, POST",
                  "access-control-max-age": "600",
                  "access-control-allow-headers":
                    "Content-Type, Authorization, Idempotency-Key, X-CSRF, X-Share, Range, traceparent, b3"
                }
              })
            }

            if (
              method !== "GET" && method !== "POST" &&
              !(path === "/public/files" && method === "PUT") && !(path === "/mcp" && method === "DELETE")
            ) {
              return reject(405, "MethodNotAllowed")
            }

            const admission = bodyAdmission(request, app)
            if (admission === "TooLarge") return reject(413, "PayloadTooLarge")

            const handle = route.pipe(
              Effect.provideService(RequestId, requestId),
              Effect.provideService(RateClient, client),
              Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(admission.limit))
            )

            return yield* Effect.gen(function*() {
              if (admission.reserve === 0) return yield* handle

              // A body waits at most one second for room. withPermits releases on exit, so a losing waiter leaks nothing.
              const admitted = yield* Ref.make(false)
              const busy = Effect.sleep("1 second").pipe(
                Effect.andThen(Ref.get(admitted)),
                Effect.flatMap((held) =>
                  held
                    ? Effect.never
                    : Effect.succeed(HttpServerResponse.setHeader(reject(503, "Unavailable"), "retry-after", "1"))
                )
              )

              return yield* Effect.raceFirst(
                bodies.withPermits(admission.reserve)(Ref.set(admitted, true).pipe(Effect.andThen(handle))),
                busy
              )
            }).pipe(
              (path === "/installed/worker" ? workers : permits).withPermitsIfAvailable(1),
              Effect.map(Option.getOrElse(() => reject(503, "Unavailable")))
            )
          })

          const response = yield* dispatch.pipe(
            Effect.catch((error: unknown) =>
              HttpServerError.isHttpServerError(error) && error.reason._tag === "RouteNotFound"
                ? Effect.succeed(reject(404, "NotFound"))
                : Effect.fail(error)
            ),
            Effect.catchCause((cause) => Effect.gen(function*() {
              if (Cause.hasInterruptsOnly(cause)) return yield* Effect.interrupt

              // A request the endpoint schema rejects is the caller's mistake, not an outage. The body names no value.
              const defect = Cause.findDefect(cause)
              if (
                Result.isSuccess(defect) && HttpApiError.HttpApiSchemaError.is(defect.success) &&
                defect.success.kind !== "ResponseHeaders"
              ) {
                return reject(400, "Invalid")
              }

              yield* reportCause(cause, app)
              yield* Effect.logError("request-failure", cause)

              return reject(503, "Unavailable")
            })),
            Effect.annotateLogs({ requestId, traceId, app, operation: fallback })
          )

          const durationMs = (yield* Clock.currentTimeMillis) - start
          const routeTemplate = span?.attributes.get("http.route")
          const operation = typeof routeTemplate === "string" ? routeTemplate : fallback

          yield* Effect.annotateCurrentSpan({ method, operation, status: response.status })
          yield* observeHttp(app, operation, response.status, durationMs)

          yield* summary(response.status, durationMs).pipe(
            Effect.annotateLogs({ app, requestId, traceId, method, operation, status: response.status, durationMs })
          )

          return HttpServerResponse.setHeaders(response, {
            "x-request-id": requestId,
            "x-trace-id": traceId,
            "cache-control": path.startsWith("/system/bootstrap/") ?
              "private, no-store" :
              (path === "/public/owner.png" || path.startsWith("/public/branding/")) &&
                (response.status === 200 || response.status === 304)
              ? response.headers["cache-control"] ?? "no-store"
              : "no-store",
            // Routes that set their own policy, such as sandboxed downloads, keep it.
            "content-security-policy": response.headers["content-security-policy"] ??
              (path === "/docs" ? referencePolicy : apiPolicy),
            "referrer-policy": "no-referrer",
            "x-content-type-options": "nosniff",
            ...(cors === "public"
              ? { "access-control-allow-origin": "*" }
              : {
                vary: "Origin",
                ...(trusted && origin
                  ? {
                    "access-control-allow-credentials": "true",
                    "access-control-allow-origin": origin,
                    "access-control-expose-headers":
                      "X-Request-Id, X-Trace-Id, Content-Disposition, Content-Range, Accept-Ranges, Retry-After"
                  }
                  : {})
              })
          })
        }).pipe(Effect.withSpan("http.request", { kind: "server", root: true }))
    }),
    { global: true }
  )
