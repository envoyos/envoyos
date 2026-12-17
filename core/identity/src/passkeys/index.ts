/**
 * Public operations for owner authentication.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { and, eq, gt, lte } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { claimInvitation, guestActive, invitationValid } from "../access/Invitations.ts"
import { type Actor, audit, type Call, denied } from "../Contract.ts"
import { checkRecoveryCode, replaceCodes, resetOwner } from "./Owner.ts"
import { challenges, credentials, owner } from "./Schema.ts"
import { authenticate, optionsFor, registration } from "./WebAuthn.ts"

const publicName = Schema.optionalKey(
  Schema.String.check(Schema.isMaxLength(64), Schema.isPattern(/^[^\p{Cc}\p{Bidi_Control}]+$/u))
)
const installationFields = {
  id: owner.id,
  bootstrap: owner.bootstrap,
  setupMode: owner.setupMode,
  workspaceName: owner.workspaceName,
  expiresAt: owner.expiresAt,
  displayName: owner.displayName
}

const Begin = Schema.Struct({
  displayName: publicName,
  mode: Schema.Literals(["bootstrap", "guest", "recover", "add", "login"]),
  secret: Schema.optionalKey(Schema.String)
})

const Finish = Schema.Struct({
  workspaceName: publicName,
  displayName: publicName,
  challenge: Schema.NonEmptyString,
  credential: Schema.Unknown
})

const freshOwner = (call: Call, id: string) => call.actor?.kind === "owner" && call.actor.id === id && call.actor.fresh

const begin = Effect.fnUntraced(function*(call: Call, input: unknown) {
  const request = yield* Schema.decodeUnknownEffect(Begin)(input).pipe(Effect.catch(() => denied))
  const { mode } = request
  const supplied = request.secret ? sha256Base64Url(request.secret) : null

  const [installation] = yield* call.tx.select(installationFields).from(owner)
  if (!installation) return yield* denied

  const proof = mode === "bootstrap" && installation.setupMode === "browser" ? installation.bootstrap : supplied

  if (mode === "bootstrap") {
    if (!proof || proof !== installation.bootstrap || (installation.expiresAt ?? 0) <= call.now) return yield* denied
  } else if (installation.bootstrap !== null) {
    return yield* denied
  }

  if (mode === "add" && !freshOwner(call, installation.id)) return yield* denied
  if (mode === "guest" && (!proof || !(yield* invitationValid(call, proof)))) return yield* denied
  if (mode === "recover") {
    if (!proof) return yield* denied
    yield* checkRecoveryCode(call, proof)
  }

  const subject = mode === "login" ? null : mode === "guest" ? randomUUID() : installation.id
  const name = mode === "bootstrap" ? request.displayName?.trim() : installation.displayName
  const options = yield* optionsFor(call, subject, mode === "guest", name || "Owner")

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
    installation: Pick<typeof owner.$inferSelect, keyof typeof installationFields>
  ) {
    const { challenge, credential, displayName, workspaceName } = yield* Schema.decodeUnknownEffect(Finish)(input).pipe(
      Effect.catch(() => denied)
    )

    const [pending] = yield* call.tx.delete(challenges).where(and(
      eq(challenges.challenge, sha256Base64Url(challenge)),
      gt(challenges.expiresAt, call.now)
    )).returning()

    if (!pending) return yield* denied
    const { mode, proof, subject } = pending
    if (mode === "login") {
      const id = yield* authenticate(call, challenge, credential)
      const kind = id === installation.id ? "owner" : "guest"
      if (kind === "guest" && !(yield* guestActive(call, id))) return yield* denied

      const login: Actor = { id, kind, fresh: true }
      yield* audit({ ...call, actor: login }, "passkey.login", id)
      return { login, result: { id, kind } }
    }

    if (!subject || (mode !== "guest" && subject !== installation.id)) return yield* denied
    if (mode === "add" && !freshOwner(call, subject)) return yield* denied

    const key = yield* registration(call, challenge, credential)
    const login: Actor = { id: subject, kind: mode === "guest" ? "guest" : "owner", fresh: true }
    const enrolled = { ...call, actor: login }

    if (mode === "guest") {
      if (!proof || subject === installation.id) return yield* denied
      yield* claimInvitation(enrolled, proof, subject)
    }

    if (mode === "bootstrap") {
      if (!proof || proof !== installation.bootstrap || (installation.expiresAt ?? 0) <= call.now) return yield* denied
      const name = workspaceName?.trim()
      if (installation.setupMode === "browser" && !name) return yield* denied

      yield* call.tx.update(owner).set({
        bootstrap: null,
        expiresAt: null,
        workspaceName: installation.setupMode === "recovery" ? installation.workspaceName : name || null,
        displayName: displayName?.trim() || installation.displayName
      }).where(eq(owner.id, subject))
    }

    if (mode === "recover") {
      if (!proof) return yield* denied
      yield* resetOwner(call, subject, proof)
    }

    const [created] = yield* call.tx.insert(credentials).values({ ...key, subject }).onConflictDoNothing()
      .returning({ id: credentials.id })
    if (!created) return yield* denied

    yield* audit(enrolled, "passkey." + mode, subject)
    const codes = mode === "bootstrap" || mode === "recover" ? yield* replaceCodes(enrolled, subject) : undefined

    return {
      login,
      bootstrap: mode === "bootstrap",
      recover: mode === "recover",
      result: { id: subject, kind: login.kind, codes }
    }
  }
)

/**
 * Handles enrollment, authentication and recovery within the current identity transaction.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const passkeys = Effect.fn("Passkeys.command")(function*(call: Call, op: string, input: unknown) {
  if (op === "begin") return yield* begin(call, input)
  if (op !== "finish" && op !== "codes") return yield* denied

  // Serialize enrollment and sign-in with recovery, including issuance of the new session.
  const [installation] = yield* call.tx.select(installationFields).from(owner).for("update")
  if (!installation) return yield* denied
  if (op === "finish") return yield* finish(call, input, installation)

  if (!freshOwner(call, installation.id)) return yield* denied
  return { result: { codes: yield* replaceCodes(call, installation.id) } }
})
