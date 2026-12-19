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

const installationFields = {
  id: owner.id,
  bootstrap: owner.bootstrap,
  displayName: owner.displayName
}

const Begin = Schema.Struct({
  mode: Schema.Literals(["guest", "recover", "add", "login"]),
  secret: Schema.optionalKey(Schema.String)
})

const Finish = Schema.Struct({
  challenge: Schema.NonEmptyString,
  credential: Schema.Unknown
})

const freshOwner = (call: Call, id: string) => call.actor?.kind === "owner" && call.actor.id === id && call.actor.fresh

// A login ceremony reveals the account kind only when it finishes. The other ceremonies fix it when they begin.
const enrolledKind = (mode: typeof Begin.fields.mode.Type): Actor["kind"] | undefined =>
  mode === "login" ? undefined : mode === "guest" ? "guest" : "owner"

const begin = Effect.fnUntraced(function*(call: Call, input: unknown, expect: Actor["kind"] | undefined) {
  const request = yield* Schema.decodeUnknownEffect(Begin)(input).pipe(Effect.catch(() => denied))
  const { mode } = request
  const proof = request.secret ? sha256Base64Url(request.secret) : null
  const kind = enrolledKind(mode)
  if (expect && kind && kind !== expect) return yield* denied

  const [installation] = yield* call.tx.select(installationFields).from(owner)
  if (!installation || installation.bootstrap !== null) return yield* denied

  if (mode === "add" && !freshOwner(call, installation.id)) return yield* denied
  if (mode === "guest" && (!proof || !(yield* invitationValid(call, proof)))) return yield* denied
  if (mode === "recover") {
    if (!proof) return yield* denied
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
      Effect.catch(() => denied)
    )

    const [pending] = yield* call.tx.delete(challenges).where(and(
      eq(challenges.challenge, sha256Base64Url(challenge)),
      gt(challenges.expiresAt, call.now)
    )).returning()

    if (!pending || !Schema.is(Begin.fields.mode)(pending.mode)) return yield* denied
    const { mode, proof, subject } = pending
    // Commit the spent challenge and the denial, but sign nobody in.
    const refuse = Effect.fnUntraced(function*(actor: Actor) {
      yield* audit({ ...call, actor }, "passkey." + mode, actor.id, "deny")
      return { denied: true } as const
    })

    if (mode === "login") {
      const id = yield* authenticate(call, challenge, credential)
      const kind = id === installation.id ? "owner" : "guest"
      if (kind === "guest" && !(yield* guestActive(call, id))) return yield* denied
      if (expect && kind !== expect) return yield* refuse({ id, kind, fresh: true })

      const login: Actor = { id, kind, fresh: true }
      yield* audit({ ...call, actor: login }, "passkey.login", id)
      return { login, result: { id, kind } }
    }

    if (!subject || (mode !== "guest" && subject !== installation.id)) return yield* denied
    if (mode === "add" && !freshOwner(call, subject)) return yield* denied
    const kind = enrolledKind(mode) ?? "owner"
    if (expect && kind !== expect) return yield* refuse({ id: subject, kind, fresh: true })

    const key = yield* registration(call, challenge, credential)
    const login: Actor = { id: subject, kind, fresh: true }
    const enrolled = { ...call, actor: login }

    if (mode === "guest") {
      if (!proof || subject === installation.id) return yield* denied
      yield* claimInvitation(enrolled, proof, subject)
    }

    if (mode === "recover") {
      if (!proof) return yield* denied
      yield* resetOwner(call, subject, proof)
    }

    const [created] = yield* call.tx.insert(credentials).values({ ...key, subject }).onConflictDoNothing()
      .returning({ id: credentials.id })
    if (!created) return yield* denied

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
 * Handles enrollment, authentication and recovery within the current identity transaction. With `expect`, a finished
 * ceremony for the other account kind spends its challenge, records a denial and returns `{ denied: true }` instead of
 * a login, so the caller can commit and answer without a session.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const passkeys = Effect.fn("Passkeys.command")(
  function*(call: Call, op: string, input: unknown, expect?: Actor["kind"]) {
    if (op !== "codes" && call.origin === "https://workspace.localhost") return yield* denied
    if (op === "begin") return yield* begin(call, input, expect)
    if (op !== "finish" && op !== "codes") return yield* denied

    // Serialize enrollment and sign-in with recovery, including issuance of the new session.
    const [installation] = yield* call.tx.select(installationFields).from(owner).for("update")
    if (!installation || installation.bootstrap !== null) return yield* denied
    if (op === "finish") return yield* finish(call, input, installation, expect)

    if (!freshOwner(call, installation.id)) return yield* denied
    return { result: { codes: yield* replaceCodes(call, installation.id) } }
  }
)
