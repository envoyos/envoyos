/**
 * Handlers for share redemption and access on the share origin.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { identityShare } from "@envoyos/api/IdentityShare"
import { CurrentGrant } from "@envoyos/api/Security"
import { type Installation, listActive } from "@envoyos/applications/Registry"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { RequestContext } from "@envoyos/identity/Contract"
import type { Credentials } from "@envoyos/identity/Credentials"
import { appCookie, resolve } from "@envoyos/identity/Sessions"
import {
  Conflict,
  Forbidden,
  Invalid,
  Missing,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { accessShare } from "@envoyos/sharing/shares/Access"
import { redeemShare } from "@envoyos/sharing/shares/Redeem"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Redacted } from "effect"
import { type HttpClient, HttpServerRequest } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import type { SqlError } from "effect/sql/SqlError"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { context } from "../../platform/http/Request.ts"
import { dropCookie, grantCookie } from "../storage/Access.ts"
import { declareOnly, renewCookie, setCookie, setHeader } from "./HomeSession.ts"
import { sharedResource } from "./SharedResources.ts"

const declared = declareOnly(Invalid, Missing, Conflict, PayloadTooLarge, RateLimited, Unavailable, Forbidden)
const grantDeclared = declareOnly(
  Invalid,
  Missing,
  Conflict,
  PayloadTooLarge,
  RateLimited,
  Unavailable,
  Forbidden,
  Unauthorized
)

/**
 * Runs `work` in one short transaction with the share session of a signed-in guest, if any, and the active apps.
 * Redemption and access call it again for their write, so each step resolves the viewer afresh.
 */
const shareTransaction = Effect.fnUntraced(function*<A, E, R>(
  apps: ReadonlyArray<string>,
  work: (installed: ReadonlyArray<Installation>) => Effect.Effect<A, E, R>
) {
  const db = yield* Database
  const request = yield* HttpServerRequest.HttpServerRequest

  // Shared content must never reach a search index, including through an error page.
  yield* setHeader("x-robots-tag", "noindex, nofollow")

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const inRequest = yield* context(tx, request, apps)
      const session = yield* inRequest(resolve(request.cookies[appCookie("share")], "share", request.headers.host))
      yield* renewCookie(appCookie("share"), session?.actor)

      return yield* inRequest(
        Effect.gen(function*() {
          const installed = yield* listActive()

          return yield* work(installed).pipe(
            Effect.updateService(RequestContext, (current) => ({ ...current, installed }))
          )
        }),
        session?.actor
      )
    })
  )
})

/**
 * Serves share redemption and access. A redeemed file or collection sets `__Host-resource` for 15 minutes, so media
 * elements can load it. A drop sets `__Host-uploader`, which identifies the uploader across visits.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const shareRoutes = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)
  const transact: Transact<
    EffectDrizzleQueryError | SqlError,
    Database | HttpClient.HttpClient | HttpServerRequest.HttpServerRequest | Credentials
  > = (work) =>
    shareTransaction(
      apps,
      (installed) => Effect.flatMap(sharedResource(installed), (resolve) => work(resolve))
    )

  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(identityShare),
    "identityShare",
    (handlers) =>
      handlers.handleAll({
        "share-redeem": Effect.fnUntraced(
          function*({ payload }) {
            const grant = yield* redeemShare(transact, payload)

            // The refused attempt has already committed its failure count.
            if ("denied" in grant) return yield* new Forbidden()

            const request = yield* HttpServerRequest.HttpServerRequest
            if ("drop" in grant) yield* setCookie(dropCookie, request.cookies[dropCookie] ?? opaqueToken())
            if ("file" in grant || "collectionId" in grant) yield* setCookie(grantCookie, grant.session, "15 minutes")

            return grant
          },
          declared
        ),
        "share-access": ({ payload }) =>
          Effect.flatMap(CurrentGrant, ({ token }) => accessShare(transact, Redacted.value(token), payload)).pipe(
            grantDeclared
          )
      })
  )

  return { group: identityShare, layer }
}
