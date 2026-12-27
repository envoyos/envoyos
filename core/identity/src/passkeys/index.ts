/**
 * Public operations for owner authentication.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { CurrentTransaction } from "@envoyos/database/Database"
import { Begin, Finish } from "@envoyos/protocol/Identity"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, lte } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { claimInvitation, guestActive, invitationValid } from "../access/Invitations.ts"
import { type Actor, audit, CurrentActor, RequestContext } from "../Contract.ts"
import { checkRecoveryCode, replaceCodes, resetOwner } from "./Owner.ts"
import { challenges, credentials, owner } from "./Schema.ts"
import { authenticate, optionsFor, registration } from "./WebAuthn.ts"

const installationFields = {
  id: owner.id,
  bootstrap: owner.bootstrap,
  displayName: owner.displayName
}

const requireOwner = Effect.fnUntraced(function*(id: string) {
  const actor = yield* CurrentActor

  if (!actor) return yield* new Unauthorized()
  if (actor.kind !== "owner" || actor.id !== id) return yield* new Forbidden()

  return actor
})

const requireFreshOwner = Effect.fnUntraced(function*(id: string) {
  const actor = yield* requireOwner(id)
  if (!actor.fresh) return yield* new FreshSignInRequired()
})

// A login ceremony reveals the account kind only when it finishes. The other ceremonies fix it when they begin.
const enrolledKind = (mode: typeof Begin.fields.mode.Type): Actor["kind"] | undefined =>
  mode === "login" ? undefined : mode === "guest" ? "guest" : "owner"

const begin = Effect.fnUntraced(function*(input: unknown, expect: Actor["kind"] | undefined) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const request = yield* Schema.decodeUnknownEffect(Begin)(input).pipe(Effect.mapError(() => new Invalid()))
  const { mode } = request
  const proof = request.secret ? sha256Base64Url(request.secret) : null
  const kind = enrolledKind(mode)
  if (expect && kind && kind !== expect) return yield* new Invalid({ field: "expect" })

  const [installation] = yield* tx.select(installationFields).from(owner)
  if (!installation || installation.bootstrap !== null) return yield* new Unauthorized()

  if (mode === "add") yield* requireFreshOwner(installation.id)
  if (mode === "guest" && (!proof || !(yield* invitationValid(proof)))) return yield* new Unauthorized()
  if (mode === "recover") {
    if (!proof) return yield* new Unauthorized()
    yield* checkRecoveryCode(proof)
  }

  const subject = mode === "login" ? null : mode === "guest" ? randomUUID() : installation.id
  const options = yield* optionsFor(subject, mode === "guest", installation.displayName || "Owner")

  yield* tx.delete(challenges).where(lte(challenges.expiresAt, now))
  yield* tx.insert(challenges).values({
    challenge: sha256Base64Url(options.challenge),
    mode,
    subject,
    proof,
    expiresAt: now + 120_000
  })

  return { result: { challenge: options.challenge, options } }
})

/**
 * A finished ceremony whose challenge is spent, ready for `finishCeremony`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SpentChallenge {
  readonly challenge: string
  readonly credential: typeof Finish.Type["credential"]
  readonly mode: typeof Begin.fields.mode.Type
  readonly subject: string | null
  readonly proof: string | null
}

/**
 * Spends the challenge of a finished ceremony. Commit this before `finishCeremony`, so a response that fails
 * verification cannot retry the same challenge. Fails with `Invalid` for a malformed request and `Unauthorized` for
 * an unknown or expired challenge.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const spendChallenge = Effect.fn("Passkeys.spendChallenge")(function*(input: unknown) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const { challenge, credential } = yield* Schema.decodeUnknownEffect(Finish)(input).pipe(
    Effect.mapError(() => new Invalid())
  )

  const [pending] = yield* tx.delete(challenges).where(and(
    eq(challenges.challenge, sha256Base64Url(challenge)),
    gt(challenges.expiresAt, now)
  )).returning()

  if (!pending || !Schema.is(Begin.fields.mode)(pending.mode)) return yield* new Unauthorized()
  const spent: SpentChallenge = {
    challenge,
    credential,
    mode: pending.mode,
    subject: pending.subject,
    proof: pending.proof
  }
  return spent
})

const finish = Effect.fnUntraced(
  function*(
    spent: SpentChallenge,
    installation: Pick<typeof owner.$inferSelect, keyof typeof installationFields>,
    expect: Actor["kind"] | undefined
  ) {
    const tx = yield* CurrentTransaction
    const { challenge, credential, mode, proof, subject } = spent
    // Commit the denial, but sign nobody in.
    const refuse = Effect.fnUntraced(function*(actor: Actor) {
      yield* audit("passkey." + mode, actor.id, "deny").pipe(Effect.provideService(CurrentActor, actor))
      return { denied: true } as const
    })

    if (mode === "login") {
      const id = yield* authenticate(challenge, credential)
      const login: Actor = id === installation.id
        ? { id: installation.id, kind: "owner", fresh: true }
        : { id: GuestId.make(id), kind: "guest", fresh: true }
      if (login.kind === "guest" && !(yield* guestActive(login.id))) return yield* new Forbidden()
      if (expect && login.kind !== expect) return yield* refuse(login)

      yield* audit("passkey.login", id).pipe(Effect.provideService(CurrentActor, login))
      return { login, result: { id, kind: login.kind } }
    }

    if (!subject || (mode !== "guest" && subject !== installation.id)) return yield* new Unauthorized()
    // Only a fresh owner receives this challenge, and it lives for two minutes, so the answer needs no second check.
    if (mode === "add") yield* requireOwner(subject)
    // Every mode but `guest` enrolls the owner, whose ID the check above matched.
    const login: Actor = enrolledKind(mode) === "guest"
      ? { id: GuestId.make(subject), kind: "guest", fresh: true }
      : { id: installation.id, kind: "owner", fresh: true }
    if (expect && login.kind !== expect) return yield* refuse(login)

    const key = yield* registration(challenge, credential)
    const enrolled = Effect.provideService(CurrentActor, login)

    if (mode === "guest") {
      if (!proof || subject === installation.id) return yield* new Unauthorized()
      yield* enrolled(claimInvitation(proof, GuestId.make(subject)))
    }

    if (mode === "recover") {
      if (!proof) return yield* new Unauthorized()
      yield* resetOwner(installation.id, proof)
    }

    const [created] = yield* tx.insert(credentials).values({ ...key, subject }).onConflictDoNothing()
      .returning({ id: credentials.id })
    if (!created) return yield* new Conflict()

    yield* enrolled(audit("passkey." + mode, subject))
    const codes = mode === "recover" ? yield* enrolled(replaceCodes(subject)) : undefined

    return {
      login,
      recover: mode === "recover",
      result: { id: subject, kind: login.kind, codes }
    }
  }
)

/**
 * Starts a passkey ceremony and stores its challenge for two minutes. `add` needs a fresh owner, `guest` a valid
 * invitation and `recover` a recovery code. A refused proof fails with `Unauthorized`, a malformed request with
 * `Invalid`, and an owner who is not fresh with `FreshSignInRequired`.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const beginCeremony = Effect.fn("Passkeys.beginCeremony")(
  (input: unknown, expect?: Actor["kind"]) => begin(input, expect)
)

// Serialize enrollment and sign-in with recovery, including issuance of the new session.
const lockedOwner = Effect.fnUntraced(function*() {
  const tx = yield* CurrentTransaction

  const [installation] = yield* tx.select(installationFields).from(owner).for("update")
  if (!installation || installation.bootstrap !== null) return yield* new Unauthorized()

  return installation
})

/**
 * Verifies a ceremony whose challenge `spendChallenge` spent and returns the login to issue. With `expect`, a
 * ceremony for the other account kind records a denial and returns `{ denied: true }` instead of a login, so the
 * caller can commit and answer without a session. A refused proof fails with `Unauthorized`, an inactive guest with `Forbidden` and a
 * passkey that is already enrolled with `Conflict`.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const finishCeremony = Effect.fn("Passkeys.finishCeremony")(
  function*(spent: SpentChallenge, expect?: Actor["kind"]) {
    return yield* finish(spent, yield* lockedOwner(), expect)
  }
)

/**
 * Replaces the fresh owner's recovery codes and returns the new ones, shown once. Fails with `FreshSignInRequired`
 * when the owner is not fresh.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const replaceRecoveryCodes = Effect.fn("Passkeys.replaceRecoveryCodes")(function*() {
  const installation = yield* lockedOwner()
  yield* requireFreshOwner(installation.id)

  return { codes: yield* replaceCodes(installation.id) }
})
