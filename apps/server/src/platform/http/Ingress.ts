/**
 * Request admission, origin checks and trace correlation.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { fixtureApplications } from "@envoyos/protocol/Application"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { observeHttp } from "@envoyos/telemetry/Telemetry"
import { Cause, Clock, Effect, Option, Semaphore } from "effect"
import { HttpRouter, HttpServerError, HttpServerRequest, HttpServerResponse } from "effect/http"
import { randomUUID } from "node:crypto"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { extensions } from "../../modules/Applications.ts"
import { admissionLayer } from "../ratelimit/Admission.ts"
import { acceptsBody } from "./Body.ts"
import { identityAssets } from "./IdentityAssets.ts"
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
      const policies = new Map(
        yield* Effect.forEach(extensions(config.apps.map((app) => app.id)), (entry) => Effect.gen(function*() {
          const policy = entry.http
          const extension = policy?.extensionOrigin ? yield* policy.extensionOrigin : undefined
          return [entry.id, { ...policy, extension }] as const
        }))
      )
      const permits = yield* Semaphore.make(64)
      const admit = yield* admissionLayer
      // Local demo traffic has its own budget so it cannot exhaust the owner’s write quota.
      const demos = config.fixtures && config.domain.endsWith(".localhost")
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
              ? path === "/auth" || path === "/auth/" || path === "/auth/browser.js" || identityAssets.has(path ?? "")
              : request.method === "POST" && (path === "/identity/begin" || path === "/identity/finish")

            if (!allowedPath || request.headers.host !== config.domain + config.suffix) {
              return HttpServerResponse.empty({ status: 404 })
            }
          }

          const start = yield* Clock.currentTimeMillis
          const requestId = randomUUID()
          const span = yield* Effect.orDie(Effect.currentSpan)
          const { traceId } = span
          const prefix = path.split("/")[1]
          const app = config.apps.find(({ id }) => id === prefix)?.id ?? "system"
          const { host, origin } = request.headers
          const method = request.method

          span.attribute("app", app)

          const policy = policies.get(prefix)
          const extension = Boolean(origin && origin === policy?.extension)
          const methods = policy?.methods ?? []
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
          const trusted = /^\/[a-zA-Z0-9./_-]*$/.test(path) && !path.includes("..") && !path.includes("//") &&
            allowed(host, path, origin, extension && policy?.allowsExtension?.(path) === true)

          const dispatch = Effect.gen(function*() {
            if (!trusted || (extension && request.headers.cookie)) {
              return reject(403, "Forbidden")
            }

            const retry = yield* admit(method, path, start, demos?.has(app))
            if (retry) return HttpServerResponse.setHeader(reject(429, "RateLimited"), "retry-after", String(retry))

            if (method === "OPTIONS") {
              return HttpServerResponse.empty({
                status: 204,
                headers: {
                  "access-control-allow-methods": ["GET", "POST", ...methods].join(", "),
                  "access-control-allow-headers":
                    "Content-Type, Authorization, Idempotency-Key, X-CSRF, X-Share, Range, traceparent, b3" +
                    (policy?.headers?.length ? ", " + policy.headers.join(", ") : "")
                }
              })
            }

            if (
              method !== "GET" && method !== "POST" && !methods.some((verb) => verb === method) &&
              !(path === "/mcp" && method === "DELETE")
            ) {
              return reject(405, "MethodNotAllowed")
            }

            return yield* Effect.gen(function*() {
              if (!(yield* acceptsBody(request, policy?.bodyLimit?.(path, method)))) {
                return reject(413, "PayloadTooLarge")
              }
              return yield* Effect.provideService(route, RequestId, requestId)
            }).pipe(permits.withPermitsIfAvailable(1), Effect.map(Option.getOrElse(() => reject(503, "Unavailable"))))
          })

          const response = yield* dispatch.pipe(
            Effect.catch((error: unknown) =>
              HttpServerError.isHttpServerError(error) && error.reason._tag === "RouteNotFound"
                ? Effect.succeed(reject(404, "NotFound"))
                : Effect.fail(error)
            ),
            Effect.catchCause((cause) => Effect.gen(function*() {
              if (Cause.hasInterruptsOnly(cause)) return yield* Effect.interrupt

              yield* reportCause(cause, app)
              yield* Effect.logError("request-failure", cause)

              return reject(503, "Unavailable")
            })),
            Effect.annotateLogs({ requestId, traceId, app, operation: fallback })
          )

          const durationMs = (yield* Clock.currentTimeMillis) - start
          const routeTemplate = span.attributes.get("http.route")
          const operation = typeof routeTemplate === "string" ? routeTemplate : fallback

          yield* Effect.annotateCurrentSpan({ method, operation, status: response.status, requestId })
          yield* observeHttp(app, operation, response.status, durationMs)

          yield* Effect.logInfo("http").pipe(
            Effect.annotateLogs({ app, requestId, traceId, method, operation, status: response.status, durationMs })
          )

          return HttpServerResponse.setHeaders(response, {
            "x-request-id": requestId,
            "x-trace-id": traceId,
            "cache-control": path === "/public/owner.png" && response.status === 200
              ? "public, max-age=300"
              : "no-store",
            "referrer-policy": "no-referrer",
            "x-content-type-options": "nosniff",
            vary: "Origin",
            ...(trusted && origin
              ? {
                ...(extension ? {} : { "access-control-allow-credentials": "true" }),
                "access-control-allow-origin": origin,
                "access-control-expose-headers":
                  "X-Request-Id, X-Trace-Id, Content-Disposition, Content-Range, Accept-Ranges, Retry-After"
              }
              : {})
          })
        }).pipe(Effect.withSpan("http.request", { kind: "server", root: true }))
    }),
    { global: true }
  )
