/**
 * Who the simulated server sees signed in: the panel's session. `owner` passes every check, and `ownerStale` is the
 * owner whose sign-in is no longer recent, so `FreshSignIn` and the writes that check it fail `FreshSignInRequired`.
 * `guest` passes `MemberSession` and fails `OwnerSession` with `Forbidden`, and `signedOut` and `expired` fail both
 * with `Unauthorized`, which ends the Console session the way a live 401 does.
 * @stability unstable
 * @since 0.0.1
 */
import { FreshSignIn, MemberSession, OwnerSession, SessionActor } from "@envoyos/api/Security"
import * as Store from "@envoyos/preview/Store"
import { Forbidden, FreshSignInRequired, Unauthorized } from "@envoyos/sdk/Errors"
import { OwnerId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Effect, Layer, SubscriptionRef } from "effect"

import type { World } from "../world/World.ts"

/**
 * The sessions the panel offers, in order.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const sessions = [
  { value: "owner", label: "Owner" },
  { value: "ownerStale", label: "Owner, verify again" },
  { value: "guest", label: "Guest" },
  { value: "signedOut", label: "Signed out" },
  { value: "expired", label: "Session expired" }
] as const

/**
 * A session's key.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Session = typeof sessions[number]["value"]

// A guest session in a scenario without guests still needs someone to be.
const visitor = "6c8e0a2b-4d6f-4b8c-9e0a-2b4d6f8a0c2e"

const actorOf = Effect.fnUntraced(function*(store: Store.Store["Service"]) {
  const { session } = yield* SubscriptionRef.get(store.settings)
  const { cast } = (yield* SubscriptionRef.get(store.state)).world as World

  if (session === "owner" || session === "ownerStale") {
    return { id: OwnerId.make(cast.owner.id), kind: "owner" as const, fresh: session === "owner", csrf: "preview" }
  }
  if (session === "guest") {
    const id = PrincipalId.make(cast.access.guests[0]?.id ?? visitor)
    return { id, kind: "guest" as const, fresh: true, csrf: "preview" }
  }

  return yield* new Unauthorized()
})

/**
 * Fail `FreshSignInRequired` unless the owner signed in recently. `FreshSignIn` runs it, and so do the handlers whose
 * production check depends on the request, such as an installation change that only renames.
 * @stability unstable
 * @category middleware
 * @since 0.0.1
 */
export const requireFresh = Effect.gen(function*() {
  if (!(yield* SessionActor).fresh) return yield* new FreshSignInRequired({})
})

/**
 * The session middleware every Console group declares. It reads the session per request, so a change in the panel
 * applies to the next request.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const sessionLayer = Layer.mergeAll(
  Layer.effect(
    OwnerSession,
    Effect.map(Store.Store, (store) => (httpEffect) =>
      Effect.gen(function*() {
        const signedIn = yield* actorOf(store)
        if (signedIn.kind !== "owner") return yield* new Forbidden()

        return yield* Effect.provideService(httpEffect, SessionActor, signedIn)
      }))
  ),
  Layer.effect(
    MemberSession,
    Effect.map(
      Store.Store,
      (store) => (httpEffect) =>
        Effect.flatMap(actorOf(store), (signedIn) => Effect.provideService(httpEffect, SessionActor, signedIn))
    )
  ),
  Layer.succeed(FreshSignIn, (httpEffect) => Effect.andThen(requireFresh, httpEffect))
)
