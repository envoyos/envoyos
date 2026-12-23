/**
 * Redemption of a share fragment into a short share session, with passphrase rate limiting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { opaqueToken } from "@envoyos/crypto/Random"
import { CurrentTransaction } from "@envoyos/database/Database"
import { audit, RequestContext } from "@envoyos/identity/Contract"
import { type ShareGrant, ShareOptions, ShareRedeem } from "@envoyos/protocol/Sharing"
import { Invalid, Malformed, Missing, RateLimited } from "@envoyos/sdk/Errors"
import { and, eq, gt, isNull, lt, lte, or, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { timingSafeEqual } from "node:crypto"

import { shares, shareSessions } from "../Schema.ts"
import {
  active,
  decodeFile,
  hashPassword,
  resource,
  sessionIdle,
  sessionLifetime,
  type Share,
  type Transact
} from "./Resolution.ts"

const id = ShareOptions.fields.resourceId

// Counts a passphrase attempt before the hash runs, so parallel guesses cannot all start before the first one fails.
// Five free guesses, then a wait that doubles from 1 minute up to 1 day. A correct passphrase resets the count.
const claimAttempt = Effect.fnUntraced(function*(row: Share) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const [claimed] = yield* tx.update(shares).set({
    failures: sql`${shares.failures} + 1`,
    retryAt: sql`case when ${shares.failures} < 4 then 0
      else ${now}::bigint + least(60000 * power(2, ${shares.failures} - 4), 86400000)::bigint end`
  }).where(and(eq(shares.id, row.id), lte(shares.retryAt, now))).returning({ id: shares.id })
  if (claimed) return

  // A locked share refuses before hashing, so waiting attempts cost nothing.
  const [locked] = yield* tx.select({ retryAt: shares.retryAt }).from(shares).where(eq(shares.id, row.id))
  const wait = (locked?.retryAt ?? now) - now

  return yield* new RateLimited({ retryAfter: Math.min(Math.max(Math.ceil(wait / 1000), 1), 3600) })
})

// A correct passphrase clears the count before the read, so a share whose item is gone never locks its owner out.
const forgive = Effect.fnUntraced(function*(row: Share) {
  const tx = yield* CurrentTransaction

  yield* tx.update(shares).set({ failures: 0, retryAt: 0 }).where(eq(shares.id, row.id))
})

// Takes one use of the share and opens a session. Zero rows updated means another viewer took the last use, or the
// owner revoked or changed the share after it was read.
const grant = Effect.fnUntraced(function*(row: Share, fingerprint: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  const [claimed] = yield* tx.update(shares).set({ uses: sql`${shares.uses} + 1`, failures: 0, retryAt: 0 })
    .where(and(
      eq(shares.id, row.id),
      eq(shares.version, row.version),
      isNull(shares.revokedAt),
      gt(shares.expiresAt, now),
      or(isNull(shares.limit), lt(shares.uses, shares.limit))
    ))
    .returning({ id: shares.id })
  if (!claimed) return yield* new Missing()

  const session = opaqueToken()
  const deadline = Math.min(row.expiresAt, now + sessionLifetime)
  const expiresAt = Math.min(deadline, now + sessionIdle)
  yield* tx.delete(shareSessions).where(lte(shareSessions.expiresAt, now))
  yield* tx.insert(shareSessions).values({
    digest: sha256Base64Url(session),
    shareId: row.id,
    expiresAt,
    deadline
  })
  yield* audit("share.redeem", row.id)
  return {
    session,
    expiresAt,
    live: row.live,
    ...(row.resourceType === "document" ? { document: true } : {}),
    actions: row.actions,
    ...(row.resourceType === "file"
      ? { file: yield* decodeFile(fingerprint).pipe(Effect.mapError(() => new Malformed())) }
      : row.resourceType === "drop"
      ? { drop: true, dropId: row.id }
      : row.resourceType === "collection"
      ? { collectionId: row.resourceId }
      : {})
  } satisfies typeof ShareGrant.Type
})

/**
 * Redeems a share fragment for a share session that lasts 15 minutes past its latest use, at most 12 hours, and
 * never past the share's own expiry. The first transaction checks the fragment and counts a
 * passphrase attempt. The passphrase hash and a document read run outside any transaction. The second transaction
 * takes a use only if the share is still unrevoked, unexpired, unchanged and under its limit.
 *
 * A wrong passphrase records the denial and returns `{ denied: true }`. A locked share fails with `RateLimited`. Every
 * other refusal, including a share revoked or used up between the two transactions, fails with `Missing`, so a
 * fragment never reveals whether its share exists.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const redeemShare = Effect.fn("Sharing.redeem")(
  function*<E = never, R = never>(transact: Transact<E, R>, input: unknown) {
    if (!Schema.is(ShareRedeem)(input)) return yield* new Invalid()

    const parts = input.fragment.split(".")
    const shareId = parts[0]
    if (!Schema.is(id)(shareId)) return yield* new Missing()

    const { row, read } = yield* transact((resolve) =>
      Effect.gen(function*() {
        const row = yield* active(shareId)
        if (!row) return yield* new Missing()
        if (row.limit !== null && row.uses >= row.limit) {
          return yield* new Missing()
        }
        if (
          row.audience === "link"
            ? parts.length !== 2 || sha256Base64Url(parts[1]) !== row.tokenDigest
            : parts.length !== 1
        ) {
          return yield* new Missing()
        }

        if (row.passwordHash) yield* claimAttempt(row)

        return { row, read: yield* resource(row, resolve) }
      })
    )

    if (row.passwordHash) {
      const key = input.passphrase ? yield* hashPassword(input.passphrase, row.id) : undefined

      if (!key || !timingSafeEqual(key, Buffer.from(row.passwordHash, "hex"))) {
        yield* transact(() => audit("share.redeem", row.id, "deny"))

        return { denied: true as const }
      }

      yield* transact(() => forgive(row))
    }

    const fingerprint = yield* read
    if (fingerprint === undefined) return yield* new Missing()

    return yield* transact(() => grant(row, fingerprint))
  }
)
