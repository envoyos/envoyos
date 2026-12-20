/**
 * Public operations for owner authentication.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Begin, Finish } from "@envoyos/protocol/Identity"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, lte } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { claimInvitation, guestActive, invitationValid } from "../access/Invitations.ts"
import { type Actor, audit, type Call } from "../Contract.ts"
import { checkRecoveryCode, replaceCodes, resetOwner } from "./Owner.ts"
import { challenges, credentials, owner } from "./Schema.ts"
import { authenticate, optionsFor, registration } from "./WebAuthn.ts"

const installationFields = {
  id: owner.id,
  bootstrap: owner.bootstrap,
  displayName: owner.displayName
}

const requireFreshOwner = Effect.fnUntraced(function*(call: Call, id: string) {
  if (!call.actor) return yield* new Unauthorized()
  if (call.actor.kind !== "owner" || call.actor.id !== id) return yield* new Forbidden()
  if (!call.actor.fresh) return yield* new FreshSignInRequired()
})

// A login ceremony reveals the account kind only when it finishes. The other ceremonies fix it when they begin.
const enrolledKind = (mode: typeof Begin.fields.mode.Type): Actor["kind"] | undefined =>
  mode === "login" ? undefined : mode === "guest" ? "guest" : "owner"

const begin = Effect.fnUntraced(function*(call: Call, input: unknown, expect: Actor["kind"] | undefined) {
  const request = yield* Schema.decodeUnknownEffect(Begin)(input).pipe(Effect.mapError(() => new Invalid()))
  const { mode } = request
  const proof = request.secret ? sha256Base64Url(request.secret) : null
  const kind = enrolledKind(mode)
  if (expect && kind && kind !== expect) return yield* new Invalid({ field: "expect" })

  const [installation] = yield* call.tx.select(installationFields).from(owner)
  if (!installation || installation.bootstrap !== null) return yield* new Unauthorized()

  if (mode === "add") yield* requireFreshOwner(call, installation.id)
  if (mode === "guest" && (!proof || !(yield* invitationValid(call, proof)))) return yield* new Unauthorized()
  if (mode === "recover") {
    if (!proof) return yield* new Unauthorized()
    yield* checkRecoveryCode(call, proof)
  }

  const subject = mode === "login" ? null : mode === "guest" ? randomUUID() : installation.id
  const options = yield* optionsFor(call, subject, mode === "guest", installation.displayName || "Owner")

  yield* call.tx.delete(challenges).where(lte(challenges.expiresAt, call.now))
  yield* call.tx.insert(challenges).values({
    challenge: sha256Base64Url(options.challenge),
    mode,
    subject,
    proof,
    expiresAt: call.now + 120_000
  })

  return { result: { challenge: options.challenge, options } }
})

const finish = Effect.fnUntraced(
  function*(
    call: Call,
    input: unknown,
    installation: Pick<typeof owner.$inferSelect, keyof typeof installationFields>,
    expect: Actor["kind"] | undefined
  ) {
    const { challenge, credential } = yield* Schema.decodeUnknownEffect(Finish)(input).pipe(
      Effect.mapError(() => new Invalid())
    )

    const [pending] = yield* call.tx.delete(challenges).where(and(
      eq(challenges.challenge, sha256Base64Url(challenge)),
      gt(challenges.expiresAt, call.now)
    )).returning()

    if (!pending || !Schema.is(Begin.fields.mode)(pending.mode)) return yield* new Unauthorized()
    const { mode, proof, subject } = pending
    // Commit the spent challenge and the denial, but sign nobody in.
    const refuse = Effect.fnUntraced(function*(actor: Actor) {
      yield* audit({ ...call, actor }, "passkey." + mode, actor.id, "deny")
      return { denied: true } as const
    })

    if (mode === "login") {
      const id = yield* authenticate(call, challenge, credential)
      const login: Actor = id === installation.id
        ? { id: installation.id, kind: "owner", fresh: true }
        : { id: PrincipalId.make(id), kind: "guest", fresh: true }
      if (login.kind === "guest" && !(yield* guestActive(call, id))) return yield* new Forbidden()
      if (expect && login.kind !== expect) return yield* refuse(login)

      yield* audit({ ...call, actor: login }, "passkey.login", id)
      return { login, result: { id, kind: login.kind } }
    }

    if (!subject || (mode !== "guest" && subject !== installation.id)) return yield* new Unauthorized()
    if (mode === "add") yield* requireFreshOwner(call, subject)
    // Every mode but `guest` enrolls the owner, whose ID the check above matched.
    const login: Actor = enrolledKind(mode) === "guest"
      ? { id: PrincipalId.make(subject), kind: "guest", fresh: true }
      : { id: installation.id, kind: "owner", fresh: true }
    if (expect && login.kind !== expect) return yield* refuse(login)

    const key = yield* registration(call, challenge, credential)
    const enrolled = { ...call, actor: login }

    if (mode === "guest") {
      if (!proof || subject === installation.id) return yield* new Unauthorized()
      yield* claimInvitation(enrolled, proof, subject)
    }

    if (mode === "recover") {
      if (!proof) return yield* new Unauthorized()
      yield* resetOwner(call, installation.id, proof)
    }

    const [created] = yield* call.tx.insert(credentials).values({ ...key, subject }).onConflictDoNothing()
      .returning({ id: credentials.id })
    if (!created) return yield* new Conflict()

    yield* audit(enrolled, "passkey." + mode, subject)
    const codes = mode === "recover" ? yield* replaceCodes(enrolled, subject) : undefined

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
export const beginCeremony = Effect.fn("Passkeys.begin")(
  (call: Call, input: unknown, expect?: Actor["kind"]) => begin(call, input, expect)
)

// Serialize enrollment and sign-in with recovery, including issuance of the new session.
const lockedOwner = Effect.fnUntraced(function*(call: Call) {
  const [installation] = yield* call.tx.select(installationFields).from(owner).for("update")
  if (!installation || installation.bootstrap !== null) return yield* new Unauthorized()

  return installation
})

/**
 * Verifies a finished ceremony and returns the login to issue. With `expect`, a ceremony for the other account kind
 * spends its challenge, records a denial and returns `{ denied: true }` instead of a login, so the caller can commit
 * and answer without a session. A refused proof fails with `Unauthorized`, an inactive guest with `Forbidden` and a
 * passkey that is already enrolled with `Conflict`.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const finishCeremony = Effect.fn("Passkeys.finish")(
  function*(call: Call, input: unknown, expect?: Actor["kind"]) {
    return yield* finish(call, input, yield* lockedOwner(call), expect)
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
export const replaceRecoveryCodes = Effect.fn("Passkeys.codes")(function*(call: Call) {
  const installation = yield* lockedOwner(call)
  yield* requireFreshOwner(call, installation.id)

  return { codes: yield* replaceCodes(call, installation.id) }
})
