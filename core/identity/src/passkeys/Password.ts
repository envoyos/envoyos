/**
 * Password access for the single owner. Guests continue to use their own passkeys.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema, Semaphore } from "effect"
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

/**
 * The password hasher has no free slot. Callers answer 503 and record no denial, since the password was never checked.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class PasswordBusy extends Schema.TaggedError<PasswordBusy>()("PasswordBusy", {}) {}

/**
 * Hashing slots shared by every password check in this process. Tests take them to hold the hasher busy.
 *
 * @internal
 */
export const passwordSlots = Semaphore.makeUnsafe(2)

const argon2Key = (message: string, nonce: string) =>
  Effect.callback<Buffer>((resume) => {
    argon2("argon2id", { message, nonce, tagLength: 32, memory: 19456, passes: 2, parallelism: 1 }, (error, key) => {
      resume(error ? Effect.die(error) : Effect.succeed(key))
    })
  })

// The scoped permit is released by the scope, so a timeout that races a successful take cannot leak it.
// Node cannot cancel an in-flight KDF, so the hash itself runs to completion.
const derive = (message: string, nonce: string) =>
  Effect.scoped(
    Semaphore.takeScoped(passwordSlots, 1).pipe(
      Effect.timeoutOrElse({ duration: "2 seconds", orElse: () => Effect.fail(new PasswordBusy()) }),
      Effect.andThen(argon2Key(message, nonce).pipe(Effect.uninterruptible))
    )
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
 * A password checked against an owner snapshot, with its derived key. Apply it in the transaction that signs in.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PasswordProof {
  readonly request: typeof Request.Type
  readonly before: Readonly<Pick<typeof owner.$inferSelect, keyof typeof fields>>
  readonly nonce: string
  readonly key: Buffer
}

/**
 * Decodes the request, reads the owner without a transaction and derives the key, so no database connection waits on
 * the hash. Checks the setup window, the setup secret and the login password. Only the owner has a password, so an
 * `expect` of `guest` fails before hashing. Fails with `Unauthorized` when a check fails and with `PasswordBusy` when
 * no hashing slot frees up within 2 seconds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const provePassword = Effect.fnUntraced(function*(input: unknown, expect?: Actor["kind"]) {
  const request = yield* Schema.decodeUnknownEffect(Request)(input).pipe(Effect.catch(() => denied))
  const { mode, password } = request
  if (expect === "guest") return yield* denied
  if (/[\uD800-\uDFFF]/u.test(password) || [...password].length < 12) return yield* denied

  const restore = mode === "restore"
  const bootstrap = mode === "setup" || restore
  const secret = request.secret ? sha256Base64Url(request.secret) : null
  const now = yield* Clock.currentTimeMillis
  const [before] = yield* (yield* Database).select(fields).from(owner)
  if (!before) return yield* denied

  if (bootstrap) {
    if (
      (!restore && !request.workspaceName?.trim()) || !before.bootstrap || (before.expiresAt ?? 0) <= now ||
      (before.setupMode === "recovery") !== restore ||
      (before.setupMode !== "browser" && before.bootstrap !== secret)
    ) return yield* denied
  } else if (before.bootstrap !== null) return yield* denied

  const [version, salt, digest] = before.passwordHash?.split("$") ?? []
  const nonce = mode === "login" && salt ? salt : opaqueToken()
  const key = yield* derive(password, nonce)
  if (mode === "login") {
    if (
      version !== "argon2id-v1" || !digest || !/^[a-f0-9]{64}$/.test(digest) ||
      !timingSafeEqual(key, Buffer.from(digest, "hex")) || before.username !== request.username.toLowerCase()
    ) return yield* denied
  }

  return { request, before, nonce, key } satisfies PasswordProof
})

/**
 * Rechecks the owner row under a lock, checks the actor and recovery rules, then writes the password and audit row.
 * Returns the same session and recovery instructions as a completed passkey ceremony. Fails with `Unauthorized`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applyPassword = Effect.fnUntraced(function*(call: Call, proof: PasswordProof) {
  const { request, before, nonce, key } = proof
  const { mode } = request
  const username = request.username.toLowerCase()
  const restore = mode === "restore"
  const bootstrap = mode === "setup" || restore
  const recover = mode === "recover"
  const changed = mode === "change"
  const secret = request.secret ? sha256Base64Url(request.secret) : null

  if (changed && (call.actor?.kind !== "owner" || !call.actor.fresh || call.actor.id !== before.id)) {
    return yield* denied
  }
  if (recover) {
    if (!secret) return yield* denied
    yield* checkRecoveryCode(call, secret)
  }

  // The snapshot was read without a lock. Recovery or a competing first visitor can win while the password is hashed.
  const [current] = yield* call.tx.select(fields).from(owner).for("update")
  if (
    !current || current.id !== before.id || current.bootstrap !== before.bootstrap ||
    current.passwordHash !== before.passwordHash || current.setupMode !== before.setupMode ||
    (bootstrap && (current.expiresAt ?? 0) <= (yield* Clock.currentTimeMillis))
  ) return yield* denied

  const login: Actor = { id: current.id, kind: "owner", fresh: true }
  const enrolled = { ...call, actor: login }
  if (recover && secret) yield* resetOwner(call, current.id, secret)
  if (changed) yield* call.tx.delete(challenges)
  if (mode !== "login") {
    yield* call.tx.update(owner).set({
      username,
      passwordHash: "argon2id-v1$" + nonce + "$" + key.toString("hex"),
      ...(bootstrap && {
        bootstrap: null,
        expiresAt: null,
        ...(!restore &&
          { workspaceName: request.workspaceName?.trim(), displayName: request.displayName?.trim() || null })
      })
    }).where(eq(owner.id, current.id))
  }

  yield* audit(enrolled, "password." + mode, current.id)
  const codes = bootstrap || recover ? yield* replaceCodes(enrolled, current.id) : undefined
  return { login, bootstrap, recover, changed, result: { id: current.id, kind: login.kind, codes } }
})
