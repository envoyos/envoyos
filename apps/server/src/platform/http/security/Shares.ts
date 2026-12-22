/**
 * Share grant middleware. A share recipient reaches only the share host, with the grant its token redeemed.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentGrant, ShareGrant } from "@envoyos/api/Security"
import { withInstalled } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import { CurrentActor } from "@envoyos/identity/Contract"
import { appCookie, resolve } from "@envoyos/identity/Sessions"
import { Forbidden, Unauthorized } from "@envoyos/sdk/Errors"
import { sessionShare } from "@envoyos/sharing/shares/Access"
import { Effect, Layer, Redacted } from "effect"
import { HttpServerRequest } from "effect/http"

import type { ServerConfig } from "../../../config/ServerConfig.ts"
import { BrowserSession } from "../BrowserSession.ts"
import { context } from "../Request.ts"

/**
 * Resolves the redeemed share on the share host and provides it to the handler.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const shareGrant = (config: ServerConfig) =>
  Layer.effect(
    ShareGrant,
    Effect.gen(function*() {
      const db = yield* Database
      const { grantCookie } = yield* BrowserSession
      const apps = config.apps.map((app) => app.id)
      const host = new URL(config.branding.origins.share).host

      return (httpEffect) =>
        Effect.gen(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest
          const token = request.headers["x-share"] ?? request.cookies[grantCookie]
          if (!token || request.headers.host !== host) return yield* new Unauthorized()
          if (request.method === "POST" && request.headers.origin !== "https://" + host) return yield* new Forbidden()

          const grant = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const inRequest = yield* context(tx, request, apps)
              const session = yield* inRequest(resolve(request.cookies[appCookie("share")], "share", host))

              return yield* inRequest(
                withInstalled(sessionShare(token)).pipe(Effect.provideService(CurrentActor, session?.actor))
              )
            })
          ).pipe(Effect.catch((error) => error instanceof Unauthorized ? Effect.fail(error) : Effect.die(error)))

          return yield* Effect.provideService(httpEffect, CurrentGrant, {
            token: Redacted.make(token),
            id: grant.id,
            app: grant.app,
            resourceType: grant.resourceType,
            resourceId: grant.resourceId,
            version: grant.version,
            live: grant.live,
            actions: grant.actions,
            maxBytes: grant.maxBytes,
            maxFiles: grant.maxFiles
          })
        })
    })
  )
