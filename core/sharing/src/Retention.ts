/**
 * Keep historical permission terms for audit, without retaining expired private document copies.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, eq, exists, inArray, isNotNull, lt, lte, or } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"
import type { SqlError } from "effect/sql"

import { shares, shareSessions, shareUploads } from "./Schema.ts"

/**
 * Erases the snapshot, link and passphrase of shares that expired by `before` or were revoked, and drops the upload
 * references of ended document shares. The share row stays as the audit record of what was granted. Returns how many
 * shares it erased.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const expireShares: Prune<EffectDrizzleQueryError | SqlError.SqlError> = Effect.fn("Sharing.expire")(
  function*(before, limit) {
    const db = yield* Database

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const ended = yield* tx.select({ id: shares.id, resourceType: shares.resourceType }).from(shares).where(and(
          or(lte(shares.expiresAt, before), isNotNull(shares.revokedAt)),
          or(
            isNotNull(shares.snapshot),
            isNotNull(shares.tokenDigest),
            isNotNull(shares.passwordHash),
            and(
              eq(shares.resourceType, "document"),
              exists(tx.select({ id: shareUploads.id }).from(shareUploads).where(eq(shareUploads.shareId, shares.id)))
            )
          )
        )).orderBy(shares.expiresAt).limit(limit).for("update", { skipLocked: true })

        if (!ended.length) return 0

        yield* tx.update(shares).set({ snapshot: null, tokenDigest: null, passwordHash: null }).where(
          inArray(shares.id, ended.map((row) => row.id))
        )

        const documents = ended.flatMap((row) => row.resourceType === "document" ? [row.id] : [])
        if (documents.length) yield* tx.delete(shareUploads).where(inArray(shareUploads.shareId, documents))

        return ended.length
      })
    )
  }
)

/**
 * Deletes recipient sessions that expired before `before`. A session is refused once it expires, so deleting it
 * changes no outcome.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const pruneSessions: Prune<EffectDrizzleQueryError> = Effect.fn("Sharing.pruneSessions")(
  function*(before, limit) {
    const db = yield* Database

    const removed = yield* db.delete(shareSessions).where(inArray(
      shareSessions.digest,
      db.select({ digest: shareSessions.digest }).from(shareSessions).where(lt(shareSessions.expiresAt, before))
        .orderBy(shareSessions.expiresAt).limit(limit).for("update", { skipLocked: true })
    )).returning({ digest: shareSessions.digest })

    return removed.length
  }
)
