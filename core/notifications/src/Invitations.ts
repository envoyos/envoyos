/**
 * Exchange a mailed link and independent address proof for a one-use guest enrollment.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction, Database, type Transaction } from "@envoyos/database/Database"
import { invitationAppActive, invite as createInvitation } from "@envoyos/identity/access/Invitations"
import { invitations } from "@envoyos/identity/access/Schema"
import { audit, provideRequest, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { vault } from "@envoyos/identity/Schema"
import { VerifyInvite } from "@envoyos/protocol/IdentityInvitations"
import { Mailbox } from "@envoyos/protocol/Notifications"
import { Conflict, Forbidden, Invalid, Missing, RateLimited } from "@envoyos/sdk/Errors"
import { and, eq, gt, inArray, isNotNull, isNull, lte, or } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect, Redacted, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { code } from "./Channels.ts"
import { NotificationsConfig } from "./NotificationsConfig.ts"
import { challenges, type transportOutcomes } from "./Schema.ts"
import { deliver } from "./Transport.ts"

/**
 * Registers an invitation with no usable guest digest until the mailbox challenge succeeds. Run it in a transaction
 * and run the effect it returns after that transaction commits: the effect mails the link and records the provider's
 * answer, so a rolled-back invitation sends nothing. A failed send leaves the invitation unusable until it expires,
 * and the owner invites again.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const invite = Effect.fn("Notifications.invite")(function*(input: Record<string, unknown>) {
  const tx = yield* CurrentTransaction
  const { origin } = yield* RequestContext

  const { email, ...options } = input

  if (!Schema.is(Mailbox)(email)) return yield* new Invalid({ field: "email" })

  const grant = yield* createInvitation(options)

  yield* tx.update(invitations).set({ digest: null }).where(eq(invitations.id, grant.id))

  const credentials = yield* Credentials
  const destination = yield* credentials.store("notifications", "invite", Redacted.make(email))
  const link = opaqueToken()
  const digest = sha256Base64Url(link)

  yield* tx.insert(challenges).values({
    invitation: grant.id,
    destination,
    link: digest,
    delivery: "pending",
    expires: 0
  })

  return Effect.gen(function*() {
    const { name } = yield* NotificationsConfig
    const delivery = yield* deliver(
      { kind: "email", address: email },
      { text: "Verify your email to request guest access to " + name + ".", link: origin + "/auth#invite=" + link },
      grant.id
    )

    const db = yield* Database
    yield* db.update(challenges).set({ delivery: delivery.outcome }).where(and(
      eq(challenges.invitation, grant.id),
      eq(challenges.delivery, "pending"),
      eq(challenges.link, digest)
    ))

    return { id: grant.id, expires: grant.expires, redeemUntil: grant.redeemUntil, delivery: delivery.outcome }
  })
})

type Verification =
  | { readonly delivery: typeof transportOutcomes[number] }
  | { readonly verified: false }
  | { readonly verified: true; readonly invitation: string }

// An answer with nothing left to send once the transaction commits.
const settled = (answer: Verification): Effect.Effect<Verification, EffectDrizzleQueryError, Database> =>
  Effect.succeed(answer)

/**
 * Only the original recipient receives the current code. Denied guesses commit their counters. Run it in a
 * transaction and run the effect it returns after that transaction commits.
 *
 * A code request claims the 60-second resend slot and stores the new code in the transaction. The returned effect
 * decrypts the address in a second short transaction, mails the code with no transaction open and records the
 * provider's answer. When the provider refuses it or no provider is configured,
 * nothing reached the guest, so the effect releases the slot and the guest can ask again at once.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const verifyInvite = Effect.fn("Notifications.verifyInvite")(function*(input: unknown) {
  const transaction = yield* CurrentTransaction
  const request = yield* RequestContext
  const { now } = request

  if (!Schema.is(VerifyInvite)(input)) return yield* new Invalid()

  const [current] = yield* transaction.select({ challenge: challenges, grant: invitations }).from(challenges)
    .innerJoin(invitations, eq(invitations.id, challenges.invitation))
    .where(and(
      eq(challenges.link, sha256Base64Url(input.link)),
      eq(challenges.verified, false),
      eq(invitations.revoked, false),
      isNull(invitations.guestId),
      gt(invitations.redeemUntil, now),
      gt(invitations.expires, now)
    )).for("update")

  if (!current?.challenge.destination || !(yield* invitationAppActive(current.grant.app))) return yield* new Missing()

  const { challenge, grant } = current
  const destination = current.challenge.destination
  const match = eq(challenges.invitation, grant.id)

  if (input.code === undefined) {
    if (challenge.sent !== null && challenge.sent + 60000 > now) {
      return yield* new RateLimited({ retryAfter: Math.max(1, Math.ceil((challenge.sent + 60000 - now) / 1000)) })
    }

    const credentials = yield* Credentials
    const proof = code()
    const digest = sha256Base64Url(input.link + proof)
    const recipient = { kind: "owner", id: grant.owner, fresh: false } as const

    yield* transaction.update(challenges).set({
      code: digest,
      sent: now,
      expires: now + 600000,
      attempts: 0,
      delivery: "pending"
    }).where(match)

    return Effect.gen(function*() {
      const db = yield* Database
      const pending = and(match, eq(challenges.delivery, "pending"), eq(challenges.code, digest))

      // The address opens in its own transaction once the challenge commits, so the challenge and invitation locks
      // never wait on the vault read and its audit row. Nothing was sent if it fails, so the resend slot is released.
      const address = yield* db.transaction((tx) =>
        credentials.use(destination, "notifications", "invite", Effect.succeed).pipe(
          provideRequest(tx, recipient, request)
        )
      ).pipe(Effect.tapError(() => db.update(challenges).set({ sent: null }).where(pending)))

      const { name } = yield* NotificationsConfig
      const delivery = yield* deliver(
        { kind: "email", address: Redacted.value(address) },
        {
          text: "Your " + name + " invitation code is " + proof + ". It expires in 10 minutes. Do not share this code."
        },
        randomUUID()
      )
      const undelivered = delivery.outcome === "rejected" || delivery.outcome === "failed"

      yield* db.update(challenges).set({ delivery: delivery.outcome, ...(undelivered && { sent: null }) })
        .where(pending)

      return { delivery: delivery.outcome }
    }).pipe(Effect.map((answer): Verification => answer))
  }

  if (challenge.attempts >= 5) return yield* new Forbidden()

  // The code expired, so the guest asks for a new one.
  if (challenge.expires <= now) return yield* new Conflict()

  if (challenge.code !== sha256Base64Url(input.link + input.code)) {
    yield* transaction.update(challenges).set({ attempts: challenge.attempts + 1 }).where(match)

    return settled({ verified: false })
  }

  const invitation = opaqueToken()

  yield* transaction.update(challenges).set({ verified: true, link: null, code: null, destination: null }).where(match)

  yield* transaction.update(invitations).set({
    digest: sha256Base64Url(invitation),
    redeemUntil: Math.min(grant.redeemUntil, now + 600000)
  }).where(eq(invitations.id, grant.id))

  yield* transaction.delete(vault).where(eq(vault.id, destination))
  yield* audit("invitation.email-verified", grant.id)

  return settled({ verified: true, invitation })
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
