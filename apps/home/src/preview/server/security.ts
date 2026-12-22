/**
 * The authentication middleware of the preview server. Each one reads the panel's session instead of a cookie, so a
 * reviewer signs in and out from the panel or through the real account screens.
 * @stability unstable
 * @since 0.0.1
 */
import { FreshSignIn, IdentityGate, MemberSession, OwnerSession, Public, SessionActor } from "@envoyos/api/Security"
import * as Store from "@envoyos/preview/Store"
import { Forbidden, FreshSignInRequired, Unauthorized } from "@envoyos/sdk/Errors"
import type { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Effect, Layer } from "effect"

import { ownerId } from "../cast.ts"
import type { Session } from "../fixtures.ts"
import type { World } from "../world/World.ts"

/**
 * The sessions the panel offers, in order.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const sessions: ReadonlyArray<{ readonly value: Session; readonly label: string }> = [
  { value: "owner", label: "Owner" },
  { value: "ownerStale", label: "Owner, verify again" },
  { value: "guest", label: "Guest" },
  { value: "signedOut", label: "Signed out" }
]

/**
 * The current session. An unknown saved value counts as signed out.
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const currentSession = Effect.map(
  Store.settings,
  ({ session }): Session => sessions.some((known) => known.value === session) ? session as Session : "signedOut"
)

/**
 * Sign the simulated browser in as `session`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const signIn = (session: Session) => Store.configure((current) => ({ ...current, session }))

const actor = Effect.gen(function*() {
  const session = yield* currentSession
  if (session === "signedOut") return yield* new Unauthorized()

  const { account } = yield* Store.read<World>()
  const guest = account.guests.find((candidate) => candidate.id === account.lastGuest) ?? account.guests[0]

  if (session === "guest") {
    if (!guest) return yield* new Unauthorized()

    return { id: guest.id as PrincipalId, kind: "guest" as const, fresh: true, csrf: "preview" }
  }

  return {
    id: (account.owner?.id ?? ownerId) as OwnerId,
    kind: "owner" as const,
    fresh: session === "owner",
    csrf: "preview"
  }
})

// Middleware may not require services of their own, so the session ones capture the tab's store when they build.
const signedInWith = (store: Store.Store["Service"], ownerOnly: boolean) =>
  Effect.gen(function*() {
    const signedIn = yield* actor
    if (ownerOnly && signedIn.kind !== "owner") return yield* new Forbidden()

    return signedIn
  }).pipe(Effect.provideService(Store.Store, store))

/**
 * Every middleware the served groups declare.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const security = Layer.mergeAll(
  Layer.succeed(Public, (httpEffect) => httpEffect),
  Layer.succeed(IdentityGate, (httpEffect) => httpEffect),
  Layer.effect(
    MemberSession,
    Effect.map(
      Store.Store,
      (store) => (httpEffect) =>
        Effect.flatMap(
          signedInWith(store, false),
          (signedIn) => Effect.provideService(httpEffect, SessionActor, signedIn)
        )
    )
  ),
  Layer.effect(
    OwnerSession,
    Effect.map(
      Store.Store,
      (store) => (httpEffect) =>
        Effect.flatMap(
          signedInWith(store, true),
          (signedIn) => Effect.provideService(httpEffect, SessionActor, signedIn)
        )
    )
  ),
  Layer.succeed(FreshSignIn, (httpEffect) =>
    Effect.gen(function*() {
      const signedIn = yield* SessionActor
      if (!signedIn.fresh) return yield* new FreshSignInRequired()

      return yield* httpEffect
    }))
)
