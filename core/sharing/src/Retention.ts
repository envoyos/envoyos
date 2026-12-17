/**
 * Keep historical permission terms for audit, without retaining expired private document copies.
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, inArray, isNotNull, lte, or } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { shares, shareSessions, shareUploads } from "./Schema.ts"

/** @internal */
export const expireShares = Effect.gen(function*() {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  yield* db.transaction((tx) => Effect.gen(function*() {
    const ended = or(lte(shares.expiresAt, now), isNotNull(shares.revokedAt))
    yield* tx.update(shares).set({ snapshot: null, tokenDigest: null, passwordHash: null }).where(
      and(ended, or(isNotNull(shares.snapshot), isNotNull(shares.tokenDigest), isNotNull(shares.passwordHash)))
    )
    yield* tx.delete(shareSessions).where(lte(shareSessions.expiresAt, now))
    yield* tx.delete(shareUploads).where(
      inArray(
        shareUploads.shareId,
        tx.select({ id: shares.id }).from(shares).where(and(ended, eq(shares.resourceType, "document")))
      )
    )
  }))
})
