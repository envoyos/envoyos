/**
 * Session cookie middleware for the owner and member surfaces, and the fresh sign-in check that follows them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { FreshSignIn, MemberSession, OwnerSession, SessionActor, Surface } from "@envoyos/api/Security"
import { Database } from "@envoyos/database/Database"
import { demoAllowed } from "@envoyos/identity/access/Invitations"
import type { Actor, RequestServices } from "@envoyos/identity/Contract"
import { appCookie, familyCookie, proof, resolve } from "@envoyos/identity/Sessions"
import { Forbidden, FreshSignInRequired, Unauthorized } from "@envoyos/sdk/Errors"
import { Context, Effect, Layer } from "effect"
import { HttpServerRequest } from "effect/http"

import { BrowserSession } from "../BrowserSession.ts"
import { context } from "../Request.ts"

type Request = HttpServerRequest.HttpServerRequest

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
