/**
 * Guest enrollment and access to invitation-scoped demo records.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { audit, type Call, denied } from "../Contract.ts"
import { demoItems, guests, invitations } from "./Schema.ts"

import { activate, narrow, permits, revokeWorkspaces } from "./Workspaces.ts"

const Invite = Schema.Struct({
  label: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(100)),
  app: Schema.NonEmptyString,
  role: Schema.NonEmptyString.check(Schema.isMaxLength(128)),
  days: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 365 })),
  workspace: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]{0,47}$/))),
  actions: Schema.optionalKey(Schema.Array(Schema.NonEmptyString).check(Schema.isMaxLength(64))),
  redeemHours: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 168 }))
})

const Claim = Schema.Struct({ invitation: Schema.NonEmptyString.check(Schema.isMaxLength(128)) })
const Id = Schema.Struct({ id: Schema.String.check(Schema.isUUID()) })
const Disable = Schema.Struct({ guestId: Schema.String.check(Schema.isUUID()) })
const Demo = Schema.Struct({
  app: Schema.NonEmptyString,
  message: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(256)))
})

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
    if (call.actor && (call.actor.kind !== "guest" || call.actor.id !== guestId)) return yield* denied
    if (!(yield* invitationValid(call, invitationDigest))) return yield* denied

    yield* call.tx.insert(guests).values({ id: guestId }).onConflictDoNothing()
    if (!(yield* guestActive(call, guestId))) return yield* denied

    const [claim] = yield* call.tx.update(invitations).set({ guestId, digest: null })
      .where(redeemable(call, invitationDigest)).returning({ id: invitations.id })
    if (!claim) return yield* denied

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

const demo = Effect.fnUntraced(function*(call: Call, body: unknown) {
  const input = yield* Schema.decodeUnknownEffect(Demo, { onExcessProperty: "error" })(body).pipe(
    Effect.catch(() => denied)
  )
  if (call.actor?.kind !== "guest" || !demoRegistered(call, input.app)) return yield* denied
  if (!(yield* guestActive(call, call.actor.id))) return yield* denied

  const [grant] = yield* call.tx.select().from(invitations).where(eligible(call, call.actor.id, input.app))
    .orderBy(desc(invitations.expires), invitations.id).limit(1).for("update")
  if (!grant) return yield* denied

  const items = yield* call.tx.select({ id: demoItems.id, message: demoItems.message }).from(demoItems)
    .where(eq(demoItems.grant, grant.id)).orderBy(demoItems.id)

  if (input.message !== undefined) {
    if (grant.role !== "tester" || items.length >= 10) return yield* denied

    const item = { id: randomUUID(), message: input.message }
    yield* call.tx.insert(demoItems).values({ ...item, grant: grant.id })
    items.push(item)
  }

  return {
    environment: "demo",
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
  if (call.actor?.kind !== "owner" || !call.actor.fresh) return yield* denied

  const owner = call.actor.id
  if (!Schema.is(Invite)(input) || "email" in input) return yield* denied
  const installed = call.installed?.find((app) => app.slug === input.app)
  const id = randomUUID()
  const tester = input.role === "tester"
  if (installed) {
    if (!input.actions || !permits(installed, input.role, input.actions)) return yield* denied
    if (tester ? !input.days || input.days > 30 : !input.workspace || input.workspace.startsWith("test-")) {
      return yield* denied
    }
  } else if (
    !demoRegistered(call, input.app) || !["reader", "tester"].includes(input.role) ||
    !input.days || input.days > 30 || input.actions || input.workspace
  ) return yield* denied

  const invitation = opaqueToken()
  const expires = input.days ? call.now + input.days * 86_400_000 : 253402300799999
  const redeemUntil = Math.min(expires, call.now + input.redeemHours * 3_600_000)

  yield* call.tx.insert(invitations).values({
    id,
    owner,
    label: input.label,
    // Reinstalling at the same slug must never inherit a previous invitation.
    app: installed?.id ?? input.app,
    role: input.role,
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
 * Handles guest invitations and access to records isolated by demo grant.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const invitationAccess = Effect.fnUntraced(function*(call: Call, op: string, input: unknown) {
  if (op === "demo") return yield* demo(call, input)
  if (op === "claim") {
    if (call.actor?.kind !== "guest" || !Schema.is(Claim)(input)) return yield* denied
    return yield* claimInvitation(call, sha256Base64Url(input.invitation), call.actor.id)
  }
  if (call.actor?.kind !== "owner") return yield* denied

  const owned = eq(invitations.owner, call.actor.id)
  if (op === "invitations") {
    return {
      invitations: (yield* call.tx.select({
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
      }).from(invitations).where(owned).orderBy(desc(invitations.expires))).map((row) => ({
        ...row,
        app: call.installed?.find((app) => app.id === row.app)?.slug ?? row.app
      }))
    }
  }
  if (!call.actor.fresh) return yield* denied
  if (op === "invite") return yield* invite(call, input)

  if (op === "narrow") return yield* narrow(call, call.actor.id, input)
  if (op === "disable") {
    if (!Schema.is(Disable)(input)) return yield* denied
    const [guest] = yield* call.tx.update(guests).set({ disabled: true }).where(eq(guests.id, input.guestId)).returning(
      { id: guests.id }
    )
    if (!guest) return yield* denied

    yield* call.tx.update(invitations).set({ revoked: true }).where(eq(invitations.guestId, input.guestId))
    yield* revokeWorkspaces(call, { guest: guest.id })
    yield* audit(call, "guest.disable", guest.id)
    return guest
  }

  if (!Schema.is(Id)(input)) return yield* denied
  const match = and(owned, eq(invitations.id, input.id))

  if (op === "reset") {
    const [grant] = yield* call.tx.select({ id: invitations.id, app: invitations.app }).from(invitations).where(match)
      .for("update")
    if (!grant || !demoRegistered(call, grant.app)) return yield* denied

    yield* call.tx.delete(demoItems).where(eq(demoItems.grant, grant.id))
    yield* audit(call, "demo.reset", grant.id)
    return { id: grant.id }
  }
  if (op !== "confirm" && op !== "cancel") return yield* denied

  const unconfirmed = and(
    isNotNull(invitations.guestId),
    eq(invitations.confirmed, false),
    gt(invitations.expires, call.now)
  )
  const [grant] = yield* call.tx.select().from(invitations)
    .where(and(match, eq(invitations.revoked, false), op === "confirm" ? unconfirmed : undefined)).for("update")
  if (!grant) return yield* denied

  if (op === "confirm" && !demoRegistered(call, grant.app)) yield* activate(call, grant, input)
  if (op === "cancel") yield* revokeWorkspaces(call, { id: grant.id })
  yield* call.tx.update(invitations).set(
    op === "confirm" ? { confirmed: true } : { revoked: true, digest: null, revision: grant.revision + 1 }
  ).where(match)
  yield* audit(call, "invitation." + op, grant.id)
  return { id: grant.id }
})
