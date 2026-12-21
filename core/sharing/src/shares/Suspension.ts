/**
 * Installation-wide suspension of every outstanding share.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { CurrentTransaction } from "@envoyos/database/Database"
import { RequestContext } from "@envoyos/identity/Contract"
import { isNull } from "drizzle-orm"
import * as Effect from "effect/Effect"

import { shares } from "../Schema.ts"

/**
 * Revokes outstanding shares during account recovery.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const suspendShares = Effect.fn("Sharing.suspend")(function*() {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext

  yield* tx.update(shares).set({ revokedAt: now, snapshot: null, tokenDigest: null, passwordHash: null })
    .where(isNull(shares.revokedAt))
})
