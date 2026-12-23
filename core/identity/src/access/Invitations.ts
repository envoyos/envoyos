/**
 * Guest enrollment and invitations for installed apps and the server's registered apps.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { Claim } from "@envoyos/protocol/Identity"
import { Disable, InvitationTarget, Invite, ongoingAccess } from "@envoyos/protocol/IdentityInvitations"
import { Forbidden, FreshSignInRequired, Invalid, Missing, Unauthorized } from "@envoyos/sdk/Errors"
import { type GuestId, InstallationId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { audit, CurrentActor, RequestContext } from "../Contract.ts"
import { guests, invitationRoles, invitations } from "./Schema.ts"
import { activate, narrow, permits, revokeWorkspaces } from "./Workspaces.ts"

/**
 * Checks whether `app` is one of the server's registered apps rather than an installation. Only `FIXTURES=true`
 * registers apps, so production has none. Their guests get reader or tester invitations with no workspace grant.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const registeredApp = (app: string) =>
  RequestContext.useSync(({ apps }) => apps.includes(app) && !Schema.is(InstallationId)(app))

/**
 * Checks whether an invitation targets a registered app or an active installed app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const invitationAppActive = (app: string) =>
  RequestContext.useSync(({ apps, installed }) =>
    (apps.includes(app) && !Schema.is(InstallationId)(app)) || !!installed?.some((entry) => entry.id === app)
  )

const redeemable = (invitationDigest: string, now: number) =>
  and(
    eq(invitations.digest, invitationDigest),
    isNull(invitations.guestId),
    eq(invitations.revoked, false),
    gt(invitations.redeemUntil, now),
    gt(invitations.expires, now)
  )

/**
 * Checks whether an invitation can still be claimed for an active app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const invitationValid = Effect.fnUntraced(function*(invitationDigest: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const [invite] = yield* tx.select({ app: invitations.app }).from(invitations)
    .where(redeemable(invitationDigest, now))

  return !!invite && (yield* invitationAppActive(invite.app))
})

/**
 * Checks whether the guest exists and is enabled. It takes no lock, so a disable committed in the same instant is not
 * seen.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const guestActive = Effect.fnUntraced(function*(id: GuestId) {
  const tx = yield* CurrentTransaction

  const [guest] = yield* tx.select().from(guests)
    .where(and(eq(guests.id, id), eq(guests.disabled, false)))

  return guest !== undefined
})

/**
 * Consumes the invitation digest and binds the pending grant to one guest.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const claimInvitation = Effect.fn("Invitations.claimInvitation")(
  function*(invitationDigest: string, guestId: GuestId) {
    const tx = yield* CurrentTransaction
    const actor = yield* CurrentActor
    const { now } = yield* RequestContext

    if (actor && (actor.kind !== "guest" || actor.id !== guestId)) return yield* new Forbidden()
    if (!(yield* invitationValid(invitationDigest))) return yield* new Missing()

    yield* tx.insert(guests).values({ id: guestId }).onConflictDoNothing()
    if (!(yield* guestActive(guestId))) return yield* new Forbidden()

    const [claim] = yield* tx.update(invitations).set({ guestId, digest: null })
      .where(redeemable(invitationDigest, now)).returning({ id: invitations.id })
    // Another claim spent the invitation first, which the guest sees as any other spent invitation.
    if (!claim) return yield* new Missing()

    yield* audit("invitation.claim", claim.id)
    return claim
  }
)

const eligible = (id: GuestId, app: string, now: number) =>
  and(
    eq(invitations.app, app),
    eq(invitations.guestId, id),
    eq(invitations.confirmed, true),
    eq(invitations.revoked, false),
    gt(invitations.expires, now)
  )

/**
 * Requires a confirmed, unexpired invitation for the active guest and registered app.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const demoAllowed = Effect.fnUntraced(function*(id: GuestId, app: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  if (!(yield* registeredApp(app)) || !(yield* guestActive(id))) return false

  const [grant] = yield* tx.select({ id: invitations.id }).from(invitations)
    .where(eligible(id, app, now)).limit(1).for("share")

  return grant !== undefined
})

/**
 * Creates a time-limited invitation after recent owner verification.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const invite = Effect.fn("Invitations.invite")(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const request = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()

  const owner = actor.id
  if (!Schema.is(Invite)(input) || "email" in input) return yield* new Invalid()
  const installed = request.installed?.find((app) => app.slug === input.app)
  const id = randomUUID()
  const tester = input.role === "tester"
  if (installed) {
    if (!input.actions || !permits(installed, input.role, input.actions)) {
      return yield* new Invalid({ field: "actions" })
    }
    if (tester ? !input.days || input.days > 30 : !input.workspace || input.workspace.startsWith("test-")) {
      return yield* new Invalid()
    }
  } else if (!(yield* registeredApp(input.app))) {
    return yield* new Missing()
  } else if (
    !["reader", "tester"].includes(input.role) || !input.days || input.days > 30 || input.actions || input.workspace
  ) return yield* new Invalid()

  const role = input.role
  if (!Schema.is(Schema.Literals(invitationRoles))(role)) return yield* new Invalid({ field: "role" })

  const invitation = opaqueToken()
  const expires = input.days ? request.now + input.days * 86_400_000 : ongoingAccess
  const redeemUntil = Math.min(expires, request.now + input.redeemHours * 3_600_000)

  yield* tx.insert(invitations).values({
    id,
    owner,
    label: input.label,
    // Reinstalling at the same slug must never inherit a previous invitation.
    app: installed?.id ?? input.app,
    role,
    // A registered app's guest gets no workspace grant, so the name only labels the invitation.
    workspace: installed ? tester ? "test-" + id : input.workspace ?? "" : "demo",
    actions: [...input.actions ?? []],
    digest: sha256Base64Url(invitation),
    createdAt: request.now,
    redeemUntil,
    expires
  })
  yield* audit("invitation.create", id)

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
export const claim = Effect.fnUntraced(function*(input: unknown) {
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "guest") return yield* new Forbidden()
  if (!Schema.is(Claim)(input)) return yield* new Invalid()

  return yield* claimInvitation(sha256Base64Url(input.invitation), actor.id)
})

/**
 * Lists the owner's invitations with app slugs, latest expiry first. Fails with `Forbidden` for any other caller.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const listInvitations = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { installed } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()

  const rows = yield* tx.select({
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
  }).from(invitations).where(eq(invitations.owner, actor.id)).orderBy(desc(invitations.expires))

  return {
    invitations: rows.map((row) => ({
      ...row,
      app: installed?.find((app) => app.id === row.app)?.slug ?? row.app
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
export const disableGuest = Effect.fnUntraced(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(Disable)(input)) return yield* new Invalid()

  const [guest] = yield* tx.update(guests).set({ disabled: true }).where(eq(guests.id, input.guestId)).returning(
    { id: guests.id }
  )
  if (!guest) return yield* new Missing()

  yield* tx.update(invitations).set({ revoked: true }).where(eq(invitations.guestId, input.guestId))
  yield* revokeWorkspaces({ guest: guest.id })
  yield* audit("guest.disable", guest.id)
  return guest
})

/**
 * Confirms a claimed invitation, which activates an installed app's workspace grant, or cancels an invitation and
 * revokes its grant. Fails with `Missing` for an unknown, revoked or, on confirm, unclaimed invitation.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const settleInvitation = Effect.fnUntraced(function*(operation: "confirm" | "cancel", input: unknown) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner") return yield* new Forbidden()
  if (!actor.fresh) return yield* new FreshSignInRequired()
  if (!Schema.is(InvitationTarget)(input)) return yield* new Invalid()

  const match = and(eq(invitations.owner, actor.id), eq(invitations.id, input.id))
  const unconfirmed = and(
    isNotNull(invitations.guestId),
    eq(invitations.confirmed, false),
    gt(invitations.expires, now)
  )
  const [grant] = yield* tx.select().from(invitations)
    .where(and(match, eq(invitations.revoked, false), operation === "confirm" ? unconfirmed : undefined)).for("update")
  if (!grant) return yield* new Missing()

  if (operation === "confirm" && !(yield* registeredApp(grant.app))) yield* activate(grant, input)
  if (operation === "cancel") yield* revokeWorkspaces({ id: grant.id })
  yield* tx.update(invitations).set(
    operation === "confirm" ? { confirmed: true } : { revoked: true, digest: null, revision: grant.revision + 1 }
  ).where(match)
  yield* audit("invitation." + operation, grant.id)

  return { id: grant.id }
})

/**
 * Handles guest invitations by operation name.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const invitationAccess = Effect.fnUntraced(function*(operation: string, input: unknown) {
  const actor = yield* CurrentActor

  switch (operation) {
    case "claim":
      return yield* claim(input)
    case "invitations":
      return yield* listInvitations()
    case "invite":
      return yield* invite(input)
    case "narrow":
      if (!actor) return yield* new Unauthorized()
      if (actor.kind !== "owner") return yield* new Forbidden()
      if (!actor.fresh) return yield* new FreshSignInRequired()
      return yield* narrow(actor.id, input)
    case "disable":
      return yield* disableGuest(input)
    case "confirm":
    case "cancel":
      return yield* settleInvitation(operation, input)
    default:
      return yield* new Invalid({ field: "operation" })
  }
})
