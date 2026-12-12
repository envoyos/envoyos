/**
 * Tide browser authentication on the shared API host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { denied } from "@envoyos/identity/Contract"
import { reportCause } from "@envoyos/telemetry/errors/Reporter"
import { DefectReporting } from "@envoyos/tide-domain/Contract"
import { Internal, Unauthenticated } from "@envoyos/tide-domain/Errors"
import { TideAccess } from "@envoyos/tide-server/modules/auth/TideAccess"
import { Cause, Effect, Layer } from "effect"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { RequestId } from "../../platform/http/RequestId.ts"
import { appSession, context } from "../identity/BrowserSession.ts"

/**
 * Rejects guest sessions and binds each mutation to the Tide origin and CSRF proof.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const tideAccess = (config: ServerConfig) =>
  Layer.merge(
    Layer.succeed(DefectReporting, (request) =>
      request.pipe(Effect.catchDefect((defect) => Effect.gen(function*() {
        yield* reportCause(Cause.die(defect), "tide")
        yield* Effect.logError("Tide request failed")
        return yield* new Internal({ requestId: yield* RequestId })
      })))),
    Layer.effect(
      TideAccess,
      Effect.gen(function*() {
        const db = yield* Database
        const apps = config.apps.map((app) => app.id)
        const origin = "https://tide." + config.domain + config.suffix

        return TideAccess.of({
          owner: (request) =>
            db.transaction((tx) => Effect.gen(function*() {
              const call = yield* context(tx, request, apps)
              const { actor, csrf } = yield* appSession(call, request, "tide")

              if (actor.kind !== "owner") return yield* denied
              if (request.headers.origin !== undefined && request.headers.origin !== origin) return yield* denied

              const write = request.method !== "GET" && request.method !== "HEAD"
              if (write && (!request.headers.origin || request.headers["x-envoyos-csrf"] !== csrf)) return yield* denied

              return actor
            })).pipe(
              Effect.catchTag("Unauthorized", () => Effect.fail(new Unauthenticated())),
              Effect.catchIf((error) => error._tag !== "Unauthenticated", Effect.die)
            )
        })
      })
    )
  )
