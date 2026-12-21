/**
 * Server implementations of the authentication middleware declared in `@envoyos/api/Security`. Each one checks its
 * credential before the endpoint decodes params or reads the body.
 *
 * @stability unstable
 * @since 0.0.1
 */
import {
  CurrentDevice,
  CurrentGrant,
  CurrentMachine,
  DeviceBearer,
  FreshSignIn,
  IdentityGate,
  MemberSession,
  OwnerSession,
  Public,
  SessionActor,
  ShareGrant,
  SignedRelay,
  Surface,
  WorkerBearer
} from "@envoyos/api/Security"
import { withInstalled } from "@envoyos/applications/Registry"
import { Database } from "@envoyos/database/Database"
import { demoAllowed } from "@envoyos/identity/access/Invitations"
import { type Actor, audit, CurrentActor, type RequestServices } from "@envoyos/identity/Contract"
import { appCookie, familyCookie, proof, resolve } from "@envoyos/identity/Sessions"
import {
  Forbidden,
  FreshSignInRequired,
  PayloadTooLarge,
  RateLimited,
  Unauthorized,
  Unavailable
} from "@envoyos/sdk/Errors"
import { sessionShare } from "@envoyos/sharing/shares/Access"
import { ByteSize, Context, Effect, Layer, Redacted } from "effect"
import { HttpEffect, HttpIncomingMessage, HttpServerRequest, HttpServerResponse } from "effect/http"

import type { ServerConfig } from "../../config/ServerConfig.ts"
import { retryAfter } from "../ratelimit/Sensitive.ts"
import { BrowserSession } from "./BrowserSession.ts"
import { context } from "./Request.ts"

type Request = HttpServerRequest.HttpServerRequest

// A paired device token is 32 random bytes in base64url.
const deviceToken = /^[A-Za-z0-9_-]{43}$/
const relayBytes = 64 * 1024

/**
 * Resolves the session cookie of `surface` in its own read transaction. `family` is the Home session, which has no
 * CSRF proof of its own: the identity gate requires a same-origin JSON request instead.
 */
type Admit = (actor: Actor) => Effect.Effect<boolean, unknown, RequestServices>

const readSession = Effect.fnUntraced(function*(
  apps: ReadonlyArray<string>,
  request: Request,
  surface: string,
  admit: Admit
) {
  const db = yield* Database
  const sessions = yield* BrowserSession
  const token = request.cookies[surface === "family" ? familyCookie : appCookie(surface)]
  if (!token || request.headers.authorization !== undefined) return yield* new Unauthorized()

  return yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const inRequest = yield* context(tx, request, apps)

      if (surface === "family") {
        const session = yield* inRequest(resolve(token))
        if (!session) return yield* new Unauthorized()
        if (!(yield* inRequest(admit(session.actor)))) return yield* new Forbidden()

        return { ...session.actor, csrf: proof(token, surface) }
      }

      const { actor, csrf } = yield* inRequest(sessions.verify(request, surface))
      if (!(yield* inRequest(admit(actor)))) return yield* new Forbidden()

      return { ...actor, csrf }
    })
  ).pipe(
    Effect.catch((error) =>
      error instanceof Unauthorized || error instanceof Forbidden ? Effect.fail(error) : Effect.die(error)
    )
  )
})

const sessionLayer = <Id>(
  service: Context.Key<Id, OwnerSession["Service"]>,
  apps: ReadonlyArray<string>,
  admit: (surface: string) => Admit
) =>
  Layer.effect(
    service,
    Effect.gen(function*() {
      const db = yield* Database
      const sessions = yield* BrowserSession

      return (httpEffect, { group }) =>
        Effect.gen(function*() {
          const surface = Context.get(group.annotations, Surface)
          const request = yield* HttpServerRequest.HttpServerRequest
          const actor = yield* readSession(apps, request, surface, admit(surface)).pipe(
            Effect.provideService(Database, db),
            Effect.provideService(BrowserSession, sessions)
          )

          return yield* Effect.provideService(httpEffect, SessionActor, actor)
        })
    })
  )

/**
 * Admits only the owner of the group's surface.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const ownerSession = (apps: ReadonlyArray<string>) =>
  sessionLayer(OwnerSession, apps, () => (actor) => Effect.succeed(actor.kind === "owner"))

/**
 * Admits the owner, and a guest the surface admits. The system and Share surfaces admit every guest, and an app
 * admits a guest with an active grant for it. A guest signs in to Home with the system cookie, so each system
 * handler that admits a guest decides what that guest may read.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const memberSession = (apps: ReadonlyArray<string>) =>
  sessionLayer(MemberSession, apps, (surface) => (actor) => {
    if (actor.kind === "owner") return Effect.succeed(true)
    if (surface === "system" || surface === "share" || surface === "family") return Effect.succeed(true)

    return demoAllowed(actor.id, surface)
  })

/**
 * Refuses an owner whose last verification is not recent.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const freshSignIn = Layer.succeed(
  FreshSignIn,
  (httpEffect) =>
    Effect.gen(function*() {
      const actor = yield* SessionActor
      if (!actor.fresh) return yield* new FreshSignInRequired()

      return yield* httpEffect
    })
)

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

// A browser always sends a cookie or an Origin on these routes, so either one marks a request that is not a device.
const deviceRequest = Effect.fnUntraced(function*(credential: Redacted.Redacted<string>) {
  const request = yield* HttpServerRequest.HttpServerRequest
  const token = Redacted.value(credential)

  if (!deviceToken.test(token) || request.headers.origin !== undefined || request.headers.cookie !== undefined) {
    return yield* new Unauthorized()
  }

  return { token: credential }
})

/**
 * Admits a paired worker machine by its bearer token.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const workerBearer = Layer.succeed(WorkerBearer, {
  bearer: (httpEffect, { credential }) =>
    Effect.flatMap(deviceRequest(credential), (machine) => Effect.provideService(httpEffect, CurrentMachine, machine))
})

/**
 * Admits a paired terminal device by its bearer token.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const deviceBearer = Layer.succeed(DeviceBearer, {
  bearer: (httpEffect, { credential }) =>
    Effect.flatMap(deviceRequest(credential), (device) => Effect.provideService(httpEffect, CurrentDevice, device))
})

/**
 * Refuses browser credentials on inbound webhooks and bounds the body before the handler reads it.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const signedRelay = Layer.succeed(
  SignedRelay,
  Effect.fnUntraced(function*(httpEffect) {
    const { headers } = yield* HttpServerRequest.HttpServerRequest

    if (headers.origin !== undefined || headers.cookie !== undefined || headers.authorization !== undefined) {
      return yield* new Forbidden()
    }

    const declared = headers["content-length"]
    if (declared !== undefined && !(Number(declared) <= relayBytes)) return yield* new PayloadTooLarge()

    return yield* Effect.provideService(httpEffect, HttpIncomingMessage.MaxBodySize, ByteSize.bytes(relayBytes))
  })
)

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

/**
 * Admits every caller.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const publicAccess = Layer.succeed(Public, (httpEffect) => httpEffect)

/**
 * Every middleware implementation, for the API role to provide once.
 *
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const layer = (config: ServerConfig) => {
  const apps = config.apps.map((app) => app.id)

  return Layer.mergeAll(
    ownerSession(apps),
    memberSession(apps),
    freshSignIn,
    shareGrant(config),
    workerBearer,
    deviceBearer,
    signedRelay,
    identityGate(config),
    publicAccess
  )
}
