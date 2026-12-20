/**
 * Guest enrollment and access to invitation-scoped demo records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Claim, Demo } from "@envoyos/protocol/Identity"
import { Disable, InvitationTarget, Invite } from "@envoyos/protocol/IdentityInvitations"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { audit, type Call } from "../Contract.ts"
import { demoItems, guests, invitationRoles, invitations } from "./Schema.ts"

import { activate, narrow, permits, revokeWorkspaces } from "./Workspaces.ts"

const demoRegistered = (call: Call, app: string) => (app === "alpha" || app === "beta") && call.apps.includes(app)

/**
 * Checks whether an invitation targets a registered demo app or an active installed app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const invitationAppActive = (call: Call, app: string): boolean =>
  demoRegistered(call, app) || !!call.installed?.some((installed) => installed.id === app)

const redeemable = (call: Call, invitationDigest: string) =>
  and(
    eq(invitations.digest, invitationDigest),
    isNull(invitations.guestId),
    eq(invitations.revoked, false),
    gt(invitations.redeemUntil, call.now),
    gt(invitations.expires, call.now)
  )

/**
 * Checks whether an invitation can still be claimed for an active app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const invitationValid = Effect.fnUntraced(function*(call: Call, invitationDigest: string) {
  const [invite] = yield* call.tx.select({ app: invitations.app }).from(invitations)
    .where(redeemable(call, invitationDigest))

  return !!invite && invitationAppActive(call, invite.app)
})

/**
 * Checks whether the guest exists and remains enabled in this transaction.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const guestActive = Effect.fnUntraced(function*(call: Call, id: string) {
  const [guest] = yield* call.tx.select().from(guests)
    .where(and(eq(guests.id, id), eq(guests.disabled, false))).for("share")

  return guest !== undefined
})

/**
 * Consumes the invitation digest and binds the pending grant to one guest.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const claimInvitation = Effect.fn("Invitations.claim")(
  function*(call: Call, invitationDigest: string, guestId: string) {
    if (call.actor && (call.actor.kind !== "guest" || call.actor.id !== guestId)) return yield* new Forbidden()
    if (!(yield* invitationValid(call, invitationDigest))) return yield* new Missing()

    yield* call.tx.insert(guests).values({ id: guestId }).onConflictDoNothing()
    if (!(yield* guestActive(call, guestId))) return yield* new Forbidden()

    const [claim] = yield* call.tx.update(invitations).set({ guestId, digest: null })
      .where(redeemable(call, invitationDigest)).returning({ id: invitations.id })
    // Another claim spent the invitation first.
    if (!claim) return yield* new Conflict()

    yield* audit(call, "invitation.claim", claim.id)
    return claim
  }
)

const eligible = (call: Call, id: string, app: string) =>
  and(
    eq(invitations.app, app),
    eq(invitations.guestId, id),
    eq(invitations.confirmed, true),
    eq(invitations.revoked, false),
    gt(invitations.expires, call.now)
  )

/**
 * Requires a confirmed, unexpired invitation for the active guest and demo app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const demoAllowed = Effect.fnUntraced(function*(call: Call, id: string, app: string) {
  if (!demoRegistered(call, app) || !(yield* guestActive(call, id))) return false

  const [grant] = yield* call.tx.select({ id: invitations.id }).from(invitations)
    .where(eligible(call, id, app)).limit(1).for("share")

  return grant !== undefined
})

/**
 * Reads the signed-in guest's demo records for one app and, with `message`, adds one when the role is `tester`.
 * Fails with `Forbidden` without a confirmed invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const demoRecords = Effect.fnUntraced(function*(call: Call, body: unknown) {
  const input = yield* Schema.decodeUnknownEffect(Demo, { onExcessProperty: "error" })(body).pipe(
    Effect.mapError(() => new Invalid())
  )
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "guest") return yield* new Forbidden()
  if (!demoRegistered(call, input.app)) return yield* new Missing()
  if (!(yield* guestActive(call, call.actor.id))) return yield* new Forbidden()

  const [grant] = yield* call.tx.select().from(invitations).where(eligible(call, call.actor.id, input.app))
    .orderBy(desc(invitations.expires), invitations.id).limit(1).for("update")
  if (!grant) return yield* new Forbidden()

  const items = yield* call.tx.select({ id: demoItems.id, message: demoItems.message }).from(demoItems)
    .where(eq(demoItems.grant, grant.id)).orderBy(demoItems.id)

  if (input.message !== undefined) {
    if (grant.role !== "tester" || items.length >= 10) return yield* new Forbidden()

    const item = { id: randomUUID(), message: input.message }
    yield* call.tx.insert(demoItems).values({ ...item, grant: grant.id })
    items.push(item)
  }

  return {
    environment: "demo" as const,
    app: input.app,
    role: grant.role,
    items: [{ id: "example", message: "Sample note" }, ...items]
  }
})

/**
 * Creates a time-limited invitation after recent owner verification.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const invite = Effect.fn("Invitations.create")(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()

  const owner = call.actor.id
  if (!Schema.is(Invite)(input) || "email" in input) return yield* new Invalid()
  const installed = call.installed?.find((app) => app.slug === input.app)
  const id = randomUUID()
  const tester = input.role === "tester"
  if (installed) {
    if (!input.actions || !permits(installed, input.role, input.actions)) {
      return yield* new Invalid({ field: "actions" })
    }
    if (tester ? !input.days || input.days > 30 : !input.workspace || input.workspace.startsWith("test-")) {
      return yield* new Invalid()
    }
  } else if (!demoRegistered(call, input.app)) {
    return yield* new Missing()
  } else if (
    !["reader", "tester"].includes(input.role) || !input.days || input.days > 30 || input.actions || input.workspace
  ) return yield* new Invalid()

  const role = input.role
  if (!Schema.is(Schema.Literals(invitationRoles))(role)) return yield* new Invalid({ field: "role" })

  const invitation = opaqueToken()
  const expires = input.days ? call.now + input.days * 86_400_000 : 253402300799999
  const redeemUntil = Math.min(expires, call.now + input.redeemHours * 3_600_000)

  yield* call.tx.insert(invitations).values({
    id,
    owner,
    label: input.label,
    // Reinstalling at the same slug must never inherit a previous invitation.
    app: installed?.id ?? input.app,
    role,
    workspace: installed ? tester ? "test-" + id : input.workspace : "demo",
    actions: [...input.actions ?? []],
    digest: sha256Base64Url(invitation),
    createdAt: call.now,
    redeemUntil,
    expires
  })
  yield* audit(call, "invitation.create", id)

  return { id, invitation, redeemUntil, expires }
})

/**
 * Binds an invitation to the signed-in guest. Fails with `Forbidden` for any other caller and `Missing` for a spent
 * invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const claim = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "guest") return yield* new Forbidden()
  if (!Schema.is(Claim)(input)) return yield* new Invalid()

  return yield* claimInvitation(call, sha256Base64Url(input.invitation), call.actor.id)
})

/**
 * Lists the owner's invitations with app slugs, latest expiry first. Fails with `Forbidden` for any other caller.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listInvitations = Effect.fnUntraced(function*(call: Call) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()

  const rows = yield* call.tx.select({
    id: invitations.id,
    app: invitations.app,
    role: invitations.role,
    workspace: invitations.workspace,
    actions: invitations.actions,
    revision: invitations.revision,
    label: invitations.label,
    guestId: invitations.guestId,
    confirmed: invitations.confirmed,
    revoked: invitations.revoked,
    redeemUntil: invitations.redeemUntil,
    expires: invitations.expires
  }).from(invitations).where(eq(invitations.owner, call.actor.id)).orderBy(desc(invitations.expires))

  return {
    invitations: rows.map((row) => ({
      ...row,
      app: call.installed?.find((app) => app.id === row.app)?.slug ?? row.app
    }))
  }
})

/**
 * Disables a guest, revokes their invitations and workspace grants. Fails with `Missing` for an unknown guest.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const disableGuest = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(Disable)(input)) return yield* new Invalid()

  const [guest] = yield* call.tx.update(guests).set({ disabled: true }).where(eq(guests.id, input.guestId)).returning(
    { id: guests.id }
  )
  if (!guest) return yield* new Missing()

  yield* call.tx.update(invitations).set({ revoked: true }).where(eq(invitations.guestId, input.guestId))
  yield* revokeWorkspaces(call, { guest: guest.id })
  yield* audit(call, "guest.disable", guest.id)
  return guest
})

/**
 * Deletes the records a demo invitation's guest created. Fails with `Missing` for an unknown invitation and `Invalid`
 * for an installed-app invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resetDemo = Effect.fnUntraced(function*(call: Call, input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(InvitationTarget)(input)) return yield* new Invalid()

  const [grant] = yield* call.tx.select({ id: invitations.id, app: invitations.app }).from(invitations)
    .where(and(eq(invitations.owner, call.actor.id), eq(invitations.id, input.id))).for("update")
  if (!grant) return yield* new Missing()

  // Only demo invitations keep records here.
  if (!demoRegistered(call, grant.app)) return yield* new Invalid({ field: "id" })

  yield* call.tx.delete(demoItems).where(eq(demoItems.grant, grant.id))
  yield* audit(call, "demo.reset", grant.id)
  return { id: grant.id }
})

/**
 * Confirms a claimed invitation, which activates an installed app's workspace grant, or cancels an invitation and
 * revokes its grant. Fails with `Missing` for an unknown, revoked or, on confirm, unclaimed invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const settleInvitation = Effect.fnUntraced(function*(call: Call, op: "confirm" | "cancel", input: unknown) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner") return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(InvitationTarget)(input)) return yield* new Invalid()

  const match = and(eq(invitations.owner, call.actor.id), eq(invitations.id, input.id))
  const unconfirmed = and(
    isNotNull(invitations.guestId),
    eq(invitations.confirmed, false),
    gt(invitations.expires, call.now)
  )
  const [grant] = yield* call.tx.select().from(invitations)
    .where(and(match, eq(invitations.revoked, false), op === "confirm" ? unconfirmed : undefined)).for("update")
  if (!grant) return yield* new Missing()

  if (op === "confirm" && !demoRegistered(call, grant.app)) yield* activate(call, grant, input)
  if (op === "cancel") yield* revokeWorkspaces(call, { id: grant.id })
  yield* call.tx.update(invitations).set(
    op === "confirm" ? { confirmed: true } : { revoked: true, digest: null, revision: grant.revision + 1 }
  ).where(match)
  yield* audit(call, "invitation." + op, grant.id)
  return { id: grant.id }
})

/**
 * Handles guest invitations and access to records isolated by demo grant, by operation name.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const invitationAccess = Effect.fnUntraced(function*(call: Call, op: string, input: unknown) {
  switch (op) {
    case "demo":
      return yield* demoRecords(call, input)
    case "claim":
      return yield* claim(call, input)
    case "invitations":
      return yield* listInvitations(call)
    case "invite":
      return yield* invite(call, input)
    case "narrow":
      if (!call.actor) return yield* new Unauthorized()
      if (call.actor.kind !== "owner") return yield* new Forbidden()
      if (!call.actor.fresh) return yield* new FreshSignInRequired()
      return yield* narrow(call, call.actor.id, input)
    case "disable":
      return yield* disableGuest(call, input)
    case "reset":
      return yield* resetDemo(call, input)
    case "confirm":
    case "cancel":
      return yield* settleInvitation(call, op, input)
    default:
      return yield* new Invalid({ field: "operation" })
  }
})
