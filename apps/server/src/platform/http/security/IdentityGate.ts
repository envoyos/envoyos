/**
 * Host, origin and attempt-limit rules for the identity endpoints. A refused request is audited.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { IdentityGate } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import { audit, CurrentActor } from "@envoyos/identity/Contract"
import { appCookie, familyCookie, resolve } from "@envoyos/identity/Sessions"
import { Forbidden, RateLimited, Unauthorized, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Layer } from "effect"
import { HttpEffect, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../../config/ServerConfig.ts"
import { retryAfter } from "../../ratelimit/Sensitive.ts"
import { context } from "../Request.ts"

type Request = HttpServerRequest.HttpServerRequest

const machineOperations: ReadonlySet<string> = new Set(["terminal", "pair", "poll"])
const shareOperations: ReadonlySet<string> = new Set(["share-access", "share-redeem"])

/**
 * Applies the identity host rules to an endpoint named after its operation. The recovery server admits only the
 * password ceremony. The handshake for a domain move runs on the proposed host, so it skips the Home host rule and
 * the attempt limit.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const identityGate = (config: ServerConfig) =>
  Layer.effect(
    IdentityGate,
    Effect.gen(function*() {
      const db = yield* Database
      const apps = config.apps.map((app) => app.id)
      const { home, share: shareOrigin } = config.branding.origins

      const denyAudit = Effect.fnUntraced(function*(request: Request, operation: string, share: boolean) {
        const host = request.headers.host

        yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const inRequest = yield* context(tx, request, apps)
            const session = share
              ? yield* inRequest(resolve(request.cookies[appCookie("share")], "share", host))
              : yield* inRequest(resolve(request.cookies[familyCookie]))

            yield* inRequest(
              audit(operation, "identity", "deny").pipe(Effect.provideService(CurrentActor, session?.actor))
            )
          })
        ).pipe(
          // A failed audit write is an outage. Log it and answer the `Unavailable` the middleware declares.
          Effect.tapError((error) => Effect.logError("deny-audit-failure", error)),
          Effect.mapError(() => new Unavailable())
        )
      })

      return (httpEffect, { endpoint }) =>
        Effect.gen(function*() {
          const operation = endpoint.identifier
          const request = yield* HttpServerRequest.HttpServerRequest
          const origin = "https://" + request.headers.host
          const share = origin === shareOrigin
          const machine = request.headers.origin === undefined && machineOperations.has(operation)
          const json = request.headers["content-type"]?.split(";")[0].trim().toLowerCase() === "application/json"

          if (config.role === "recovery" && operation !== "password") return yield* new Forbidden()
          if (!machine && request.headers.origin !== origin) return yield* new Forbidden()
          if (share !== shareOperations.has(operation) || !json) return yield* new Forbidden()

          if (operation !== "domain") {
            if (!share && origin !== home) return yield* new Forbidden()
            if ((operation === "begin" || operation === "finish") && !config.branding.passkeys) {
              return yield* new Forbidden()
            }

            const retry = yield* retryAfter(operation).pipe(
              Effect.provideService(Database, db),
              Effect.catch(() => Effect.fail(new Unavailable()))
            )
            if (retry) {
              yield* HttpEffect.appendPreResponseHandler((_, response) =>
                Effect.succeed(HttpServerResponse.setHeader(response, "retry-after", String(retry)))
              )

              return yield* new RateLimited({ retryAfter: Math.min(retry, 3600) })
            }
          }

          yield* HttpEffect.appendPreResponseHandler((_, response) =>
            Effect.succeed(HttpServerResponse.setHeader(response, "cache-control", "no-store"))
          )

          return yield* httpEffect.pipe(
            Effect.tapError((error) =>
              error instanceof Unauthorized || error instanceof Forbidden
                ? denyAudit(request, operation, share)
                : Effect.void
            )
          )
        })
    })
  )
