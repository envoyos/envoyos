/**
 * Collection admission shares the same quota lock as reservations and publication.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import type { Transaction } from "@envoyos/database/Database"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { UploadError } from "../Contract.ts"
import { heldReservation, liveObject } from "./Quota.ts"
import { collections, objects, uploads } from "./Schema.ts"

type Scope = { app: string; owner: PrincipalId; collectionId: string | null }

/**
 * Derives the collection UUID from the authenticated installation and declared kind.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function collectionId(installation: string, kind: string) {
  const hash = sha256Hex(Buffer.from(JSON.stringify([installation, kind])))
  return [hash.slice(0, 8), hash.slice(8, 12), "8" + hash.slice(13, 16), "a" + hash.slice(17, 20), hash.slice(20, 32)]
    .join("-")
}

/**
 * Enforces the aggregate byte cap while concurrent uploads are still in flight.
 * @stability unstable
 * @category validation
 * @since 0.0.1
 */
export const checkCollection = Effect.fnUntraced(
  function*(tx: Transaction, scope: Scope, mediaType: string | undefined, extra: number) {
    const { app, owner, collectionId: id } = scope
    if (!id) return
    const [policy] = yield* tx.select().from(collections).where(
      and(eq(collections.app, app), eq(collections.owner, owner), eq(collections.id, id))
    )
    if (!policy) return
    if (mediaType !== undefined && !policy.mediaTypes.includes(mediaType)) {
      return yield* new UploadError({ reason: "Invalid" })
    }

    const now = yield* Clock.currentTimeMillis
    const [stored] = yield* tx.select({ bytes: sum(objects.bytes) }).from(objects).where(
      and(eq(objects.app, app), eq(objects.owner, owner), eq(objects.collectionId, id), liveObject(now))
    )
    const [pending] = yield* tx.select({ bytes: sum(uploads.bytes) }).from(uploads).where(
      and(eq(uploads.app, app), eq(uploads.owner, owner), eq(uploads.collectionId, id), heldReservation(now))
    )
    if (Number(stored.bytes) + Number(pending.bytes) + extra > policy.limitBytes) {
      return yield* new UploadError({ reason: "QuotaExceeded" })
    }
    return policy.retentionMs
  }
)
