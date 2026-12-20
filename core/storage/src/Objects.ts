/**
 * Live file metadata, version chains and owner-scoped object changes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { Missing } from "@envoyos/sdk/Errors"
import type { ObjectId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, inArray, isNull, notExists, or, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { type Access, event } from "./Contract.ts"
import { checkCollection } from "./uploads/Collections.ts"
import { liveObject, lockQuota, usage } from "./uploads/Quota.ts"
import { blobs, collections, nativeObjects, objects, processingJobs, quotas, uploads } from "./uploads/Schema.ts"

type Scope = { readonly app: string; readonly owner: PrincipalId }
const live = ({ app, owner }: Scope, now: number) =>
  and(eq(objects.app, app), eq(objects.owner, owner), liveObject(now))
const metadata = {
  id: objects.id,
  name: objects.name,
  mediaType: objects.mediaType,
  bytes: objects.bytes,
  sha256: objects.sha256,
  version: objects.version,
  rootId: objects.rootId,
  previousId: objects.previousId,
  sourceId: objects.sourceId,
  variant: objects.variant,
  collectionId: objects.collectionId,
  createdAt: objects.createdAt,
  expiresAt: objects.expiresAt
}

/**
 * Resolves a live object and its physical blob within the owner and app scope.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const lookup = Effect.fnUntraced(function*(tx: Transaction, scope: Scope, id: ObjectId, now: number) {
  const [row] = yield* tx.select({ ...metadata, key: blobs.key, location: blobs.location }).from(objects).innerJoin(
    blobs,
    eq(objects.blobId, blobs.id)
  ).where(and(live(scope, now), eq(objects.id, id), isNull(blobs.deletedAt)))
  return row
})

/**
 * Serializes object identity, file metadata and checksum for share validation.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.1
 */
export const fingerprint = (
  { id, name, mediaType, bytes, sha256 }: Pick<
    typeof objects.$inferSelect,
    "id" | "name" | "mediaType" | "bytes" | "sha256"
  >
) => JSON.stringify({ id, name, mediaType, bytes, sha256 })

/**
 * Lists live metadata newest first, optionally restricted to a collection, version history or derivative
 * set.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const catalog = Effect.fnUntraced(
  function*(
    tx: Transaction,
    scope: Scope,
    now: number,
    filter?: { collectionId: string } | { rootId: ObjectId } | { sourceId: ObjectId }
  ) {
    return yield* tx.select(metadata).from(objects).where(
      and(
        live(scope, now),
        !filter
          ? undefined
          : "collectionId" in filter
          ? eq(objects.collectionId, filter.collectionId)
          : "rootId" in filter
          ? eq(objects.rootId, filter.rootId)
          : eq(objects.sourceId, filter.sourceId)
      )
    ).orderBy(desc(objects.createdAt), objects.id)
  }
)

/**
 * Reports the quota, reservations and physical bytes still eligible for reclamation.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const statistics = Effect.fnUntraced(function*(tx: Transaction, scope: Scope) {
  const { app, owner } = scope
  const limit = yield* lockQuota(tx, app, owner)
  const totals = yield* usage(tx, app, owner)
  const rows = yield* tx.select({ size: sum(blobs.bytes), deleted: blobs.deletedAt }).from(blobs).where(
    and(eq(blobs.app, app), eq(blobs.owner, owner), isNull(blobs.reclaimedAt))
  ).groupBy(blobs.deletedAt)
  return {
    ...totals,
    limit,
    physical: Number(rows.find((r) => r.deleted === null)?.size ?? 0),
    reclaimable: rows.reduce((n, r) => r.deleted === null ? n : n + Number(r.size), 0)
  }
})

/**
 * Changes collection membership or deletes an object while holding the quota lock. A move checks the target
 * collection's media types and byte limit, failing `UploadError` `Invalid` or `QuotaExceeded`, and applies its
 * retention. Moving to the current collection changes nothing and publishes no event.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const mutate = Effect.fnUntraced(
  function*(
    scope: Scope,
    id: ObjectId,
    change: { collectionId: string | null } | "delete",
    access?: Access,
    expiredOnly = false
  ) {
    const db = yield* Database
    return yield* db.transaction((tx) => Effect.gen(function*() {
      const { app, owner } = scope
      yield* lockQuota(tx, app, owner)
      if (access) yield* access.check(tx, "use", 0)
      const now = yield* Clock.currentTimeMillis
      const [row] = yield* tx.select().from(objects).where(
        and(eq(objects.id, id), eq(objects.app, app), eq(objects.owner, owner), isNull(objects.deletedAt))
      ).for("update")
      if (!row || expiredOnly && (row.expiresAt === null || row.expiresAt > now)) {
        if (expiredOnly) return { ok: false }
        return yield* new Missing()
      }

      if (change === "delete") {
        const retired = yield* tx.update(objects).set({ deletedAt: now }).where(and(
          eq(objects.app, app),
          eq(objects.owner, owner),
          isNull(objects.deletedAt),
          or(
            eq(objects.id, id),
            and(
              eq(objects.sourceId, id),
              inArray(objects.variant, [
                "auto-preview",
                "auto-ocr",
                "job-thumbnail",
                "job-pdf",
                "job-ocr",
                "job-derivative"
              ])
            )
          )
        )).returning({ id: objects.id, blobId: objects.blobId })

        for (const file of retired) {
          const refs = yield* tx.$count(objects, and(eq(objects.blobId, file.blobId), isNull(objects.deletedAt)))
          if (!refs) yield* tx.update(blobs).set({ deletedAt: now }).where(eq(blobs.id, file.blobId))
          if (file.id !== id) yield* event(tx, app, owner, "storage.object.deleted", file.id, now)
        }
      } else {
        if (change.collectionId === row.collectionId) return { ok: true }

        // The target collection's policy applies as it does on upload, under the same quota lock.
        const target = { app, owner, collectionId: change.collectionId }
        const retention = yield* checkCollection(tx, target, row.mediaType, row.bytes)
        const expiresAt = retention ? Math.min(row.expiresAt ?? Infinity, now + retention) : row.expiresAt
        yield* tx.update(objects).set({ collectionId: change.collectionId, expiresAt }).where(eq(objects.id, id))
      }
      yield* event(tx, app, owner, change === "delete" ? "storage.object.deleted" : "storage.object.moved", id, now)
      return { ok: true }
    }))
  }
)

/**
 * Retire every owner's files, uploads and native keys in the installation purge transaction.
 * Reconciliation handles provider cleanup after retention and backup checks.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const retireStorage = Effect.fnUntraced(function*(tx: Transaction, { app }: { app: string }, now: number) {
  // Acquire the same row locks as an upload before releasing the allocations.
  yield* tx.delete(quotas).where(eq(quotas.app, app))

  yield* tx.update(uploads).set({ state: "aborted" }).where(and(eq(uploads.app, app), eq(uploads.state, "pending")))
  yield* tx.update(objects).set({ deletedAt: now }).where(and(eq(objects.app, app), isNull(objects.deletedAt)))

  const references = tx.select({ id: objects.id }).from(objects).where(
    and(eq(objects.blobId, blobs.id), isNull(objects.deletedAt))
  )
  yield* tx.update(blobs).set({ deletedAt: now }).where(
    and(eq(blobs.app, app), isNull(blobs.deletedAt), notExists(references))
  )

  yield* tx.delete(nativeObjects).where(eq(nativeObjects.app, app))
  yield* tx.delete(processingJobs).where(eq(processingJobs.app, app))
  yield* tx.delete(collections).where(eq(collections.app, app))
})
