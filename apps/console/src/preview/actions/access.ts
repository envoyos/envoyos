/**
 * The access domain's actions: guest invitations, shares, sessions, devices and credentials, named
 * `access.<verb>`. `changeAccess` is the server's `dashboard.changeAccess`; the rest are the panel's. Each announces
 * the identity event production sends, so the access lists refresh.
 * @stability unstable
 * @since 0.0.1
 */
import type { AccessChange } from "@envoyos/api/Dashboard"
import * as Store from "@envoyos/preview/Store"
import { Conflict, Invalid, Missing } from "@envoyos/sdk/Errors"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { previewId } from "../ids.ts"
import { type AccessSlice, makeShare } from "../world/access.ts"
import type { World } from "../world/World.ts"
import { find, replace } from "./records.ts"

type Guest = AccessSlice["guests"][number]
type Outcome = Result.Result<Store.Change<World>, Conflict | Invalid | Missing>

const day = 86_400_000

const withAccess = (world: World, change: Partial<AccessSlice>): World => ({
  ...world,
  access: { ...world.access, ...change }
})

const setGuest = (world: World, guest: Guest, name: string): Outcome =>
  Store.change(
    withAccess(world, { guests: replace(world.access.guests, (each) => each.id === guest.id, () => guest) }),
    { resource: "invitation", id: guest.id, name }
  )

const changeGuest = (world: World, guest: Guest, change: typeof AccessChange.Type): Outcome => {
  if (guest.revoked) return Result.fail(new Conflict({}))

  switch (change.action) {
    case "confirm":
      return guest.confirmed || guest.guest !== change.guestId
        ? Result.fail(new Conflict({}))
        : setGuest(world, { ...guest, confirmed: true, revision: guest.revision + 1 }, "identity.invitation.accepted")
    case "narrow":
      if (guest.revision !== change.revision) return Result.fail(new Conflict({}))
      if (change.actions.some((action) => !guest.actions.includes(action))) {
        return Result.fail(new Invalid({ field: "actions" }))
      }

      return setGuest(
        world,
        { ...guest, actions: change.actions, revision: guest.revision + 1 },
        "identity.guest.granted"
      )
    case "reset":
      return guest.demo
        ? setGuest(world, { ...guest, revision: guest.revision + 1 }, "identity.guest.granted")
        : Result.fail(new Conflict({}))
    case "disable":
    case "cancel":
      return setGuest(world, { ...guest, revoked: true, revision: guest.revision + 1 }, "identity.invitation.revoked")
    // `changeAccess` routes these to devices, sessions and shares.
    case "revoke":
    case "signOut":
    case "unpublish":
      return Result.fail(new Missing({}))
  }
}

/**
 * Apply an owner change to the access record `id`, routed by the action as production routes it. `revoke` revokes a
 * device, and a device already revoked stays revoked. `signOut` ends a session. `unpublish` revokes a share, and a share
 * already revoked is `Missing`. Every other action changes a guest invitation, where a change that no longer applies
 * fails `Conflict`. An id the action cannot name fails `Missing`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeAccess = Store.defineAction(
  "access.change",
  (world: World, id: string, change: typeof AccessChange.Type): Outcome => {
    if (change.action === "revoke") {
      const device = world.access.devices.find((each) => each.id === id)
      if (device?.revoked) return Store.change(world)
      if (device) {
        return Store.change(
          withAccess(world, {
            devices: replace(world.access.devices, (each) => each.id === id, () => ({ ...device, revoked: true }))
          }),
          { resource: "device", id, name: "identity.device.revoked" }
        )
      }

      return Result.fail(new Missing({}))
    }

    if (change.action === "signOut") {
      if (!world.access.sessions.some((each) => each.id === id)) return Result.fail(new Missing({}))

      // Production announces no live event for a session; the change refreshes every list.
      return Store.change(withAccess(world, { sessions: world.access.sessions.filter((each) => each.id !== id) }))
    }

    if (change.action === "unpublish") {
      const share = world.access.shares.find((each) => each.id === id && each.revoked === null)
      if (!share) return Result.fail(new Missing({}))

      return Store.change(
        withAccess(world, {
          shares: replace(world.access.shares, (each) => each.id === id, () => ({
            ...share,
            revoked: world.now,
            status: "Revoked"
          }))
        }),
        { resource: "share", id, name: "sharing.link.revoked" }
      )
    }

    const guest = world.access.guests.find((each) => each.id === id)
    if (!guest) return Result.fail(new Missing({}))
    if ((change.action === "disable" || change.action === "confirm") && guest.guest !== change.guestId) {
      return Result.fail(new Conflict({}))
    }

    return changeGuest(world, guest, change)
  }
)

/**
 * Invite a guest by name. The invitation waits to be claimed for two days.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const inviteGuest = Store.defineAction("access.invite", (world: World, name: string) => {
  const id = previewId("invitation", 2_000 + world.access.guests.length)
  const guest: Guest = {
    id,
    name,
    app: world.cast.platform.apps[0]?.slug ?? "system",
    demo: false,
    role: "reader",
    workspace: "family",
    actions: ["files.read"],
    revision: 1,
    redeemUntil: world.now + 2 * day,
    createdAt: world.now,
    guest: null,
    expires: world.now + 30 * day,
    confirmed: false,
    revoked: false
  }

  return Store.change(
    withAccess(world, { guests: [guest, ...world.access.guests] }),
    { resource: "invitation", id, name: "identity.invitation.created" }
  )
})

const claimed = (world: World) => world.access.guests.filter((guest) => guest.guest !== null).length

/**
 * The invited person claims an invitation, which then waits for the owner's approval.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const claimInvitation = Store.defineAction(
  "access.claim",
  (world: World, id: string) =>
    Result.flatMap(
      find(world.access.guests, (guest) => guest.id === id),
      (guest): Outcome =>
        guest.guest !== null || guest.revoked
          ? Result.fail(new Conflict({}))
          : setGuest(
            world,
            // Claims only grow, so their count never names a guest an earlier claim made.
            { ...guest, guest: GuestId.make(previewId("guest", 3_000 + claimed(world))) },
            "identity.invitation.accepted"
          )
    )
)

/**
 * Revoke a guest's invitation and access.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeGuest = Store.defineAction(
  "access.revokeGuest",
  (world: World, id: string) => changeAccess.apply(world, id, { action: "cancel" })
)

/**
 * Share a new document by link from the first app.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const createShare = Store.defineAction("access.share", (world: World) => {
  const index = world.access.shares.length
  const share = makeShare({
    id: previewId("share", 10_000 + index),
    index,
    app: world.cast.platform.apps[0]?.slug ?? "system",
    guest: world.cast.access.guests[0] ? GuestId.make(world.cast.access.guests[0].id) : null,
    created: world.now
  })

  return Store.change(
    withAccess(world, { shares: [share, ...world.access.shares] }),
    { resource: "share", id: share.id, name: "sharing.link.created" }
  )
})

/**
 * Revoke a share link.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeShare = Store.defineAction(
  "access.revokeShare",
  (world: World, id: string) => changeAccess.apply(world, id, { action: "unpublish" })
)

/**
 * Revoke a paired device.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeDevice = Store.defineAction(
  "access.revokeDevice",
  (world: World, id: string) => changeAccess.apply(world, id, { action: "revoke" })
)

/**
 * Sign a session out. It leaves the sessions list.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const revokeSession = Store.defineAction(
  "access.revokeSession",
  (world: World, id: string) => changeAccess.apply(world, id, { action: "signOut" })
)

/**
 * Rotate a saved credential: a new version, used from now on, which also lifts a suspension.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const rotateCredential = Store.defineAction(
  "access.rotate",
  (world: World, id: string) =>
    Result.flatMap(find(world.access.credentials, (credential) => credential.id === id), (credential) =>
      Store.change(
        withAccess(world, {
          credentials: replace(world.access.credentials, (each) => each.id === id, () => ({
            ...credential,
            rotatedAt: world.now,
            version: String(Number(credential.version) + 1),
            suspended: false
          }))
        })
      ))
)

/**
 * Every access action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const accessActions: ReadonlyArray<Store.AnyAction<World>> = [
  changeAccess,
  inviteGuest,
  claimInvitation,
  revokeGuest,
  createShare,
  revokeShare,
  revokeDevice,
  revokeSession,
  rotateCredential
]
