/**
 * Owner enrollment, authentication and recovery operations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { Database } from "@envoyos/database/Database"
import { Conflict, Unauthorized } from "@envoyos/sdk/Errors"
import { eq, isNotNull, sql } from "drizzle-orm"
import { Clock, Effect, Redacted } from "effect"
import { randomUUID } from "node:crypto"

import { audit, type Call } from "../Contract.ts"
import { challenges, credentials, owner, recoveryCodes } from "./Schema.ts"

/**
 * Issues a redacted enrollment token valid for 15 minutes while the installation has no enrolled owner.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const issueBootstrap = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const token = Redacted.make(opaqueToken())
  const bootstrap = sha256Base64Url(Redacted.value(token))
  const expiresAt = now + 15 * 60_000

  const [issued] = yield* db.insert(owner).values({ id: randomUUID(), bootstrap, expiresAt }).onConflictDoUpdate({
    target: owner.singleton,
    set: {
      bootstrap,
      expiresAt,
      setupMode: sql`case when ${owner.setupMode} = 'recovery' then 'recovery' else 'protected' end`
    },
    setWhere: isNotNull(owner.bootstrap)
  }).returning({ id: owner.id })

  // An owner is already enrolled.
  if (!issued) return yield* new Conflict()
  return token
})

/**
 * Invalidates all previous recovery codes and returns the new codes in plaintext once.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const replaceCodes = Effect.fnUntraced(function*(call: Call, ownerId: string) {
  const codes = Array.from({ length: 8 }, () => opaqueToken())

  yield* call.tx.delete(recoveryCodes)
  yield* call.tx.insert(recoveryCodes).values(codes.map((code) => ({ digest: sha256Base64Url(code) })))
  yield* audit(call, "recovery.codes", ownerId)

  return codes
})

/**
 * Checks a recovery code digest without consuming it.
 *
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const checkRecoveryCode = Effect.fnUntraced(function*(call: Call, proof: string) {
  const [valid] = yield* call.tx.select().from(recoveryCodes).where(eq(recoveryCodes.digest, proof))
  if (!valid) return yield* new Unauthorized()
})

/**
 * Checks the recovery proof and revokes both owner sign-in methods and pending challenges.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resetOwner = Effect.fnUntraced(function*(call: Call, ownerId: string, proof: string) {
  yield* checkRecoveryCode(call, proof)
  yield* call.tx.update(owner).set({ username: null, passwordHash: null }).where(eq(owner.id, ownerId))
  yield* call.tx.delete(challenges)
  yield* call.tx.delete(credentials).where(eq(credentials.subject, ownerId))
})
