/**
 * Password access for the single owner. Guests continue to use their own passkeys.
 * @stability unstable
 * @since 0.0.1
 */
import { digestsEqual, sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { minimumPasswordLength, PasswordRequest } from "@envoyos/protocol/Identity"
import { Conflict, Forbidden, FreshSignInRequired, Invalid, Unauthorized } from "@envoyos/sdk/Errors"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema, Semaphore } from "effect"
import { argon2, timingSafeEqual } from "node:crypto"

import { type Actor, audit, CurrentActor } from "../Contract.ts"
import { checkRecoveryCode, replaceCodes, resetOwner } from "./Owner.ts"
import { challenges, owner } from "./Schema.ts"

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
 * @stability unstable
 * @category constants
 * @since 0.0.1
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
  ).pipe(outside("password.derive"))

// A stored password as `version$salt$digest`. Anything else matches no key.
const matches = (stored: string | null | undefined, key: Buffer) => {
  const [version, salt, digest] = stored?.split("$") ?? []

  return version === "argon2id-v1" && !!salt && !!digest && /^[a-f0-9]{64}$/.test(digest) &&
    timingSafeEqual(key, Buffer.from(digest, "hex"))
}

const saltOf = (stored: string | null | undefined) => stored?.split("$")[1] || undefined

/**
 * Answers whether `password` is the owner's current one. It reads the owner without a transaction, so no database
 * connection waits on the hash, and hashes even when no password is stored, so the time taken reveals nothing. Fails
 * with `PasswordBusy` when no hashing slot frees up within 2 seconds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const matchesPassword = Effect.fn("Password.matches")(function*(password: string) {
  const [account] = yield* (yield* Database).select({ passwordHash: owner.passwordHash }).from(owner)
  const key = yield* derive(password, saltOf(account?.passwordHash) ?? opaqueToken())

  return matches(account?.passwordHash, key)
})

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
  readonly request: typeof PasswordRequest.Type
  readonly before: Readonly<Pick<typeof owner.$inferSelect, keyof typeof fields>>
  readonly nonce: string
  readonly key: Buffer
}

/**
 * Decodes the request, reads the owner without a transaction and derives the key, so no database connection waits on
 * the hash. Checks the setup window, the setup secret and the login password. Only the owner has a password, so an
 * `expect` of `guest` fails before hashing. Fails with `Unauthorized` when a check fails, with `Invalid` for a
 * malformed request or a new password that is too short, and with `PasswordBusy` when no hashing slot frees up within
 * 2 seconds.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const provePassword = Effect.fnUntraced(function*(input: unknown, expect?: Actor["kind"]) {
  const request = yield* Schema.decodeUnknownEffect(PasswordRequest)(input).pipe(Effect.mapError(() => new Invalid()))
  const { mode, password } = request
  if (expect === "guest") return yield* new Unauthorized()

  // A short password can only be wrong at sign-in, but a new one is invalid input.
  if (/[\uD800-\uDFFF]/u.test(password) || [...password].length < minimumPasswordLength) {
    return yield* mode === "login" ? new Unauthorized() : new Invalid({ field: "password" })
  }

  const restore = mode === "restore"
  const bootstrap = mode === "setup" || restore
  const secret = request.secret ? sha256Base64Url(request.secret) : null
  const now = yield* Clock.currentTimeMillis
  const [before] = yield* (yield* Database).select(fields).from(owner)
  if (!before) return yield* new Unauthorized()

  if (bootstrap) {
    if (
      (!restore && !request.workspaceName?.trim()) || !before.bootstrap || (before.expiresAt ?? 0) <= now ||
      (before.setupMode === "recovery") !== restore ||
      (before.setupMode !== "browser" && (!secret || !digestsEqual(before.bootstrap, secret)))
    ) return yield* new Unauthorized()
  } else if (before.bootstrap !== null) return yield* new Unauthorized()

  const nonce = (mode === "login" ? saltOf(before.passwordHash) : undefined) ?? opaqueToken()
  const key = yield* derive(password, nonce)
  if (
    mode === "login" &&
    (!matches(before.passwordHash, key) || before.username !== request.username.toLowerCase())
  ) return yield* new Unauthorized()

  return { request, before, nonce, key } satisfies PasswordProof
})

/**
 * Rechecks the owner row under a lock, checks the actor and recovery rules, then writes the password and audit row.
 * Returns the same session and recovery instructions as a completed passkey ceremony. A refused proof fails with
 * `Unauthorized`, a password change by an owner who is not fresh with `FreshSignInRequired`, and an owner row that
 * changed since the proof with `Conflict`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applyPassword = Effect.fnUntraced(function*(proof: PasswordProof) {
  const tx = yield* CurrentTransaction
  const actor = yield* CurrentActor

  const { request, before, nonce, key } = proof
  const { mode } = request
  const username = request.username.toLowerCase()
  const restore = mode === "restore"
  const bootstrap = mode === "setup" || restore
  const recover = mode === "recover"
  const changed = mode === "change"
  const secret = request.secret ? sha256Base64Url(request.secret) : null

  if (changed) {
    if (!actor) return yield* new Unauthorized()
    if (actor.kind !== "owner" || actor.id !== before.id) return yield* new Forbidden()
    if (!actor.fresh) return yield* new FreshSignInRequired()
  }
  if (recover) {
    if (!secret) return yield* new Unauthorized()
    yield* checkRecoveryCode(secret)
  }

  // The snapshot was read without a lock. Recovery or a competing first visitor can win while the password is hashed.
  const [current] = yield* tx.select(fields).from(owner).for("update")
  if (
    !current || current.id !== before.id || current.bootstrap !== before.bootstrap ||
    current.passwordHash !== before.passwordHash || current.setupMode !== before.setupMode ||
    (bootstrap && (current.expiresAt ?? 0) <= (yield* Clock.currentTimeMillis))
  ) return yield* new Conflict()

  const login: Actor = { id: current.id, kind: "owner", fresh: true }
  const enrolled = Effect.provideService(CurrentActor, login)
  if (recover && secret) yield* resetOwner(current.id, secret)
  if (changed) yield* tx.delete(challenges)
  if (mode !== "login") {
    yield* tx.update(owner).set({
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

  yield* enrolled(audit("password." + mode, current.id))
  const codes = bootstrap || recover ? yield* enrolled(replaceCodes(current.id)) : undefined
  return { login, bootstrap, recover, changed, result: { id: current.id, kind: login.kind, codes } }
})
