/**
 * Account transitions. The identity handlers and the Account panel section run the same actions, so a ceremony
 * finished in the real screens replays after a reload like a panel change.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import { Conflict, Forbidden, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import { ownerId } from "../cast.ts"
import {
  type Account,
  type Entry,
  invitation,
  nextGuest,
  pairing,
  recoveryCodes,
  type SetupState
} from "../world/account.ts"
import type { World } from "../world/World.ts"

/**
 * The account screens the panel can open `/auth` on.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Flow =
  | "signIn"
  | "recover"
  | "invite"
  | "passkeys"
  | "pairing"
  | "claim"
  | "invitation"
  | "setupBrowser"
  | "setupProtected"
  | "restore"
  | "setupClosed"

const account = (world: World, next: Partial<Account>): World => ({
  ...world,
  account: { ...world.account, ...next }
})

const changed = (world: World, name: string, id = "account") => Store.change(world, { resource: "account", id, name })

const setupOf: Partial<Record<Flow, SetupState>> = {
  setupBrowser: "browser",
  setupProtected: "protected",
  restore: "recovery",
  setupClosed: "expired"
}

// The first open invitation, or a new one when every invitation is taken.
const openInvitation = (world: World) => {
  const open = world.account.invitations.find((candidate) => candidate.claimedBy === null)
  if (open) return { world, open }

  const created = invitation(world.account.invitations.length + 1)

  return { world: account(world, { invitations: [...world.account.invitations, created] }), open: created }
}

const entryOf = (flow: Flow, open: { readonly code: string; readonly link: string }): Entry => {
  if (flow === "recover" || flow === "invite" || flow === "passkeys" || flow === "pairing") return { page: flow }
  if (flow === "claim") return { claim: open.code }
  if (flow === "invitation") return { link: open.link }

  return {}
}

/**
 * Open `/auth` on `flow`. A setup flow puts the workspace back into that setup state; any other flow needs a finished
 * workspace, so it completes setup if the scenario has an owner.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const enter = Store.defineAction("account.enter", (world: World, flow: Flow) => {
  const setup = setupOf[flow]
  if (!setup && !world.account.owner) return Result.fail(new Conflict({}))

  const { open, world: next } = openInvitation(world)

  return changed(
    account(next, { setup: setup ?? "complete", entry: entryOf(flow, open), opened: world.account.opened + 1 }),
    "account.entered"
  )
})

const issue = (world: World) => ({ issued: world.account.issued + 1, codes: recoveryCodes(world.account.issued + 1) })

/**
 * First setup: the owner's sign-in and the workspace's name. Issues the first recovery codes.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setUp = Store.defineAction(
  "account.setUp",
  (world: World, username: string, password: string, workspace: string, name: string | null) =>
    world.account.setup === "browser" || world.account.setup === "protected"
      ? changed(
        account(world, {
          setup: "complete",
          owner: { id: ownerId, name, username, password },
          workspace,
          ...issue(world)
        }),
        "account.setUp"
      )
      : Result.fail(new Forbidden())
)

/**
 * Restore on the recovery server: the restored owner's new sign-in. Issues new recovery codes.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const restore = Store.defineAction(
  "account.restore",
  (world: World, username: string, password: string) =>
    world.account.setup === "recovery"
      ? changed(
        account(world, {
          setup: "complete",
          owner: { id: ownerId, name: world.account.owner?.name ?? null, username, password },
          ...issue(world)
        }),
        "account.restored"
      )
      : Result.fail(new Forbidden())
)

/**
 * Save the owner's new username and password.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const changeSignIn = Store.defineAction(
  "account.changeSignIn",
  (world: World, username: string, password: string) => {
    const owner = world.account.owner
    if (!owner) return Result.fail(new Unauthorized())

    return changed(account(world, { owner: { ...owner, username, password } }), "account.changed")
  }
)

const spend = (world: World, code: string) => {
  const owner = world.account.owner
  if (!owner || !world.account.codes.includes(code)) return undefined

  return { owner, codes: world.account.codes.filter((candidate) => candidate !== code) }
}

/**
 * Recover the owner with a recovery code and a new password. Recovery removes every passkey and issues new codes.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const recoverWithPassword = Store.defineAction(
  "account.recoverWithPassword",
  (world: World, code: string, username: string, password: string) => {
    const spent = spend(world, code)
    if (!spent) return Result.fail(new Unauthorized())

    return changed(
      account(world, {
        owner: { ...spent.owner, username, password },
        passkeys: world.account.passkeys.filter((passkey) => passkey.kind !== "owner"),
        ...issue(world)
      }),
      "account.recovered"
    )
  }
)

/**
 * Recover the owner with a recovery code and a new passkey, which replaces every other owner passkey.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const recoverWithPasskey = Store.defineAction(
  "account.recoverWithPasskey",
  (world: World, code: string, id: string, publicKey: string) => {
    const spent = spend(world, code)
    if (!spent) return Result.fail(new Unauthorized())

    return changed(
      account(world, {
        passkeys: [
          ...world.account.passkeys.filter((passkey) => passkey.kind !== "owner"),
          { id, publicKey, account: spent.owner.id, kind: "owner" }
        ],
        ...issue(world)
      }),
      "account.recovered"
    )
  }
)

/**
 * Register another owner passkey.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const addPasskey = Store.defineAction("account.addPasskey", (
  world: World,
  id: string,
  publicKey: string
): Result.Result<Store.Change<World>, Conflict | Unauthorized> => {
  const owner = world.account.owner
  if (!owner) return Result.fail(new Unauthorized())
  if (world.account.passkeys.some((passkey) => passkey.id === id)) return Result.fail(new Conflict({}))

  return changed(
    account(world, { passkeys: [...world.account.passkeys, { id, publicKey, account: owner.id, kind: "owner" }] }),
    "passkey.added",
    id
  )
})

/**
 * Replace the owner's recovery codes.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const replaceCodes = Store.defineAction("account.replaceCodes", (world: World) =>
  world.account.owner
    ? changed(account(world, issue(world)), "account.codesReplaced")
    : Result.fail(new Unauthorized()))

const claimable = (world: World, code: string) =>
  world.account.invitations.find((candidate) => candidate.code === code && candidate.claimedBy === null)

const claimed = (world: World, code: string, guest: string) =>
  world.account.invitations.map((candidate) => candidate.code === code ? { ...candidate, claimedBy: guest } : candidate)

/**
 * Accept invitation `code` as a new guest with a new passkey. The guest waits for the owner to confirm them.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const join = Store.defineAction("account.join", (world: World, code: string, id: string, publicKey: string) => {
  if (!claimable(world, code)) return Result.fail(new Unauthorized())

  const guest = nextGuest(world.account)

  return changed(
    account(world, {
      guests: [...world.account.guests, { id: guest, name: "New guest", apps: [], approved: false }],
      lastGuest: guest,
      passkeys: [...world.account.passkeys, { id, publicKey, account: guest, kind: "guest" }],
      invitations: claimed(world, code, guest)
    }),
    "guest.joined",
    guest
  )
})

/**
 * Bind invitation `code` to an existing guest.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const claim = Store.defineAction("account.claim", (
  world: World,
  code: string,
  guest: string
): Result.Result<Store.Change<World>, Missing | Unauthorized> => {
  if (!claimable(world, code)) return Result.fail(new Missing())
  if (!world.account.guests.some((candidate) => candidate.id === guest)) return Result.fail(new Unauthorized())

  return changed(account(world, { invitations: claimed(world, code, guest) }), "invitation.claimed", code)
})

/**
 * Remember which guest signed in last, so the guest session and the guest desktop belong to them.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const signInGuest = Store.defineAction(
  "account.signInGuest",
  (world: World, guest: string) =>
    world.account.guests.some((candidate) => candidate.id === guest)
      ? changed(account(world, { lastGuest: guest }), "guest.signedIn", guest)
      : Result.fail(new Missing())
)

/**
 * Confirm a guest who joined, so they can sign in to Home.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const approveGuest = Store.defineAction(
  "account.approveGuest",
  (world: World, guest: string) =>
    world.account.guests.some((candidate) => candidate.id === guest && !candidate.approved)
      ? changed(
        account(world, {
          guests: world.account.guests.map((candidate) =>
            candidate.id === guest ? { ...candidate, approved: true } : candidate
          )
        }),
        "guest.approved",
        guest
      )
      : Result.fail(new Missing())
)

/**
 * Approve the pending pairing with `code`.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const approvePairing = Store.defineAction(
  "account.approvePairing",
  (world: World, code: string) =>
    world.account.pairings.some((candidate) => candidate.code === code && !candidate.approved)
      ? changed(
        account(world, {
          pairings: world.account.pairings.map((candidate) =>
            candidate.code === code ? { ...candidate, approved: true } : candidate
          )
        }),
        "pairing.approved",
        code
      )
      : Result.fail(new Missing())
)

/**
 * A new device asks to pair. Its code shows in the panel.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const requestPairing = Store.defineAction("account.requestPairing", (world: World) => {
  const created = pairing(world.account.pairings.length + 1, world.now)

  return changed(account(world, { pairings: [...world.account.pairings, created] }), "pairing.requested", created.code)
})

/**
 * The owner sends a new invitation. Its code, mailed link and emailed code show in the panel.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const invite = Store.defineAction("account.invite", (world: World) => {
  const created = invitation(world.account.invitations.length + 1)

  return changed(
    account(world, { invitations: [...world.account.invitations, created] }),
    "invitation.created",
    created.code
  )
})

/**
 * Every account action.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const accountActions = [
  enter,
  setUp,
  restore,
  changeSignIn,
  recoverWithPassword,
  recoverWithPasskey,
  addPasskey,
  replaceCodes,
  join,
  claim,
  signInGuest,
  approveGuest,
  approvePairing,
  requestPairing,
  invite
]
