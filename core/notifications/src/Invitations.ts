/**
 * Exchange a mailed link and independent address proof for a one-use guest enrollment.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import type { Transaction } from "@envoyos/database/Database"
import { invitationAppActive, invite as createInvitation } from "@envoyos/identity/access/Invitations"
import { invitations } from "@envoyos/identity/access/Schema"
import { audit, type Call } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { VerifyInvite } from "@envoyos/protocol/IdentityInvitations"
import { mailbox } from "@envoyos/protocol/Notifications"
import { Conflict, Forbidden, Invalid, Missing, RateLimited } from "@envoyos/sdk/Errors"
import { and, eq, gt, inArray, isNotNull, isNull, lte, or } from "drizzle-orm"
import { Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { code } from "./Channels.ts"
import { challenges } from "./Schema.ts"
import { deliver } from "./Transport.ts"

/**
 * Registers an invitation with no usable guest digest until the mailbox challenge succeeds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const invite = Effect.fn("Notifications.invite")(function*(call: Call, input: Record<string, unknown>) {
  const { email, ...options } = input

  if (!Schema.is(mailbox)(email)) return yield* new Invalid({ field: "email" })

  const grant = yield* createInvitation(call, options)

  yield* call.tx.update(invitations).set({ digest: null }).where(eq(invitations.id, grant.id))

  const credentials = yield* Credentials
  const destination = yield* credentials.store(call, "notifications", "invite", Redacted.make(email))
  const link = opaqueToken()
  const delivery = yield* deliver(
    { kind: "email", address: email },
    { text: "Verify your email to request guest access to EnvoyOS.", link: call.origin + "/auth#invite=" + link },
    grant.id
  )

  yield* call.tx.insert(challenges).values({
    invitation: grant.id,
    destination,
    link: sha256Base64Url(link),
    delivery: delivery.outcome,
    expires: 0
  })

  return { id: grant.id, expires: grant.expires, redeemUntil: grant.redeemUntil, delivery: delivery.outcome }
})

/**
 * Only the original recipient receives the current code. Denied guesses commit their counters.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verifyInvite = Effect.fn("Notifications.verifyInvite")(function*(call: Call, input: unknown) {
  if (!Schema.is(VerifyInvite)(input)) return yield* new Invalid()

  const [current] = yield* call.tx.select({ challenge: challenges, grant: invitations }).from(challenges)
    .innerJoin(invitations, eq(invitations.id, challenges.invitation))
    .where(and(
      eq(challenges.link, sha256Base64Url(input.link)),
      eq(challenges.verified, false),
      eq(invitations.revoked, false),
      isNull(invitations.guestId),
      gt(invitations.redeemUntil, call.now),
      gt(invitations.expires, call.now)
    )).for("update")

  if (!current?.challenge.destination || !invitationAppActive(call, current.grant.app)) return yield* new Missing()

  const { challenge, grant } = current
  const destination = current.challenge.destination
  const match = eq(challenges.invitation, grant.id)

  if (input.code === undefined) {
    if (challenge.sent !== null && challenge.sent + 60000 > call.now) {
      return yield* new RateLimited({ retryAfter: Math.max(1, Math.ceil((challenge.sent + 60000 - call.now) / 1000)) })
    }

    const credentials = yield* Credentials
    const proof = code()
    const recipient = { kind: "owner", id: grant.owner, fresh: false } as const
    const delivery = yield* credentials.use(
      { ...call, actor: recipient },
      destination,
      "notifications",
      "invite",
      (address) =>
        deliver(
          { kind: "email", address: Redacted.value(address) },
          {
            text: "Your EnvoyOS invitation code is " + proof + ". It expires in 10 minutes. Do not share this code."
          },
          randomUUID()
        )
    )

    yield* call.tx.update(challenges).set({
      code: sha256Base64Url(input.link + proof),
      sent: call.now,
      expires: call.now + 600000,
      attempts: 0,
      delivery: delivery.outcome
    }).where(match)

    return { delivery: delivery.outcome }
  }

  if (challenge.attempts >= 5) return yield* new Forbidden()

  // The code expired, so the guest asks for a new one.
  if (challenge.expires <= call.now) return yield* new Conflict()

  if (challenge.code !== sha256Base64Url(input.link + input.code)) {
    yield* call.tx.update(challenges).set({ attempts: challenge.attempts + 1 }).where(match)

    return { verified: false as const }
  }

  const invitation = opaqueToken()

  yield* call.tx.update(challenges).set({ verified: true, link: null, code: null, destination: null }).where(match)

  yield* call.tx.update(invitations).set({
    digest: sha256Base64Url(invitation),
    redeemUntil: Math.min(grant.redeemUntil, call.now + 600000)
  }).where(eq(invitations.id, grant.id))

  yield* call.tx.delete(vault).where(eq(vault.id, destination))
  yield* audit(call, "invitation.email-verified", grant.id)

  return { verified: true as const, invitation }
})

/**
 * Erases the encrypted destination and pending challenges when enrollment closes without a claim.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const expireInvites = Effect.fnUntraced(function*(tx: Transaction, now: number) {
  const expired = yield* tx.select({ id: challenges.invitation, destination: challenges.destination })
    .from(challenges)
    .innerJoin(invitations, eq(invitations.id, challenges.invitation))
    .where(and(
      isNotNull(challenges.link),
      or(eq(invitations.revoked, true), lte(invitations.redeemUntil, now), lte(invitations.expires, now))
    )).limit(50).for("update", { of: challenges, skipLocked: true })

  if (!expired.length) return

  yield* tx.update(challenges).set({ link: null, code: null, destination: null }).where(
    inArray(challenges.invitation, expired.map((row) => row.id))
  )

  yield* tx.delete(vault).where(inArray(vault.id, expired.flatMap((row) => row.destination ? [row.destination] : [])))
})
