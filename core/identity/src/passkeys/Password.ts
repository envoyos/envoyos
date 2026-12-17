/**
 * Password access for the single owner. Guests continue to use their own passkeys.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { eq } from "drizzle-orm"
import { Clock, Effect, Option, Schema, Semaphore } from "effect"
import { argon2, timingSafeEqual } from "node:crypto"

import { type Actor, audit, type Call, denied } from "../Contract.ts"
import { checkRecoveryCode, replaceCodes, resetOwner } from "./Owner.ts"
import { challenges, owner } from "./Schema.ts"

const name = Schema.String.check(Schema.isMaxLength(64), Schema.isPattern(/^[^\p{Cc}\p{Bidi_Control}]+$/u))
const Request = Schema.Struct({
  mode: Schema.Literals(["setup", "login", "change", "recover", "restore"]),
  username: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/)),
  password: Schema.String.check(Schema.isMaxLength(128)),
  workspaceName: Schema.optionalKey(name),
  displayName: Schema.optionalKey(name),
  secret: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(512)))
})

// Do not queue expensive work while holding database connections. Node cannot cancel an in-flight KDF.
const slots = Semaphore.makeUnsafe(2)
const derive = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  }).pipe(
    slots.withPermitsIfAvailable(1),
    Effect.uninterruptible,
    Effect.flatMap((result) => Option.isSome(result) ? Effect.succeed(result.value) : denied)
  )

const fields = {
  id: owner.id,
  bootstrap: owner.bootstrap,
  setupMode: owner.setupMode,
  expiresAt: owner.expiresAt,
  username: owner.username,
  passwordHash: owner.passwordHash
}

/**
 * Returns the same session and recovery instructions as a completed passkey ceremony.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const passwordAccess = Effect.fnUntraced(function*(call: Call, input: unknown) {
  const request = yield* Schema.decodeUnknownEffect(Request)(input).pipe(Effect.catch(() => denied))
  const { mode, password } = request
  if (/[\uD800-\uDFFF]/u.test(password) || [...password].length < 15) return yield* denied
  const username = request.username.toLowerCase()
  const restore = mode === "restore"
  const bootstrap = mode === "setup" || restore
  const recover = mode === "recover"
  const changed = mode === "change"
  const workspaceName = request.workspaceName?.trim()
  const proof = request.secret ? sha256Base64Url(request.secret) : null
  const [before] = yield* call.tx.select(fields).from(owner)
  if (!before) return yield* denied
  if (bootstrap) {
    if (
      (!restore && !workspaceName) || !before.bootstrap || (before.expiresAt ?? 0) <= call.now ||
      (before.setupMode === "recovery") !== restore ||
      (before.setupMode !== "browser" && before.bootstrap !== proof)
    ) return yield* denied
  } else if (before.bootstrap !== null) return yield* denied

  if (changed && (call.actor?.kind !== "owner" || !call.actor.fresh || call.actor.id !== before.id)) {
    return yield* denied
  }
  if (recover) {
    if (!proof) return yield* denied
    yield* checkRecoveryCode(call, proof)
  }

  const [version, salt, digest] = before.passwordHash?.split("$") ?? []
  const nonce = mode === "login" && salt ? salt : opaqueToken()
  const key = yield* derive(password, nonce)
  if (mode === "login") {
    if (
      version !== "argon2id-v1" || !digest || !/^[a-f0-9]{64}$/.test(digest) ||
      !timingSafeEqual(key, Buffer.from(digest, "hex")) || before.username !== username
    ) return yield* denied
  }

  // Recovery or a competing first visitor can win while the password is being hashed.
  const [current] = yield* call.tx.select(fields).from(owner).for("update")
  if (
    !current || current.id !== before.id || current.bootstrap !== before.bootstrap ||
    current.passwordHash !== before.passwordHash || current.setupMode !== before.setupMode ||
    (bootstrap && (current.expiresAt ?? 0) <= (yield* Clock.currentTimeMillis))
  ) return yield* denied

  const login: Actor = { id: current.id, kind: "owner", fresh: true }
  const enrolled = { ...call, actor: login }
  if (recover && proof) yield* resetOwner(call, current.id, proof)
  if (changed) yield* call.tx.delete(challenges)
  if (mode !== "login") {
    yield* call.tx.update(owner).set({
      username,
      passwordHash: "argon2id-v1$" + nonce + "$" + key.toString("hex"),
      ...(bootstrap && {
        bootstrap: null,
        expiresAt: null,
        ...(!restore && { workspaceName, displayName: request.displayName?.trim() || null })
      })
    }).where(eq(owner.id, current.id))
  }

  yield* audit(enrolled, "password." + mode, current.id)
  const codes = bootstrap || recover ? yield* replaceCodes(enrolled, current.id) : undefined
  return { login, bootstrap, recover, changed, result: { id: current.id, kind: login.kind, codes } }
})
