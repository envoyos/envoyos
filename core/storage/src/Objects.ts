/**
 * Live file metadata, version chains and owner-scoped object changes.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import { Invalid, Missing } from "@envoyos/sdk/Errors"
import type { ObjectId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, desc, eq, gt, inArray, isNull, lt, notExists, or, sum } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { Clock, Effect } from "effect"

import type { Access } from "./Contract.ts"
import { checkCollection } from "./uploads/Collections.ts"
import { inventory, liveObject, lockQuota } from "./uploads/Quota.ts"
import { blobs, collections, nativeObjects, objects, processingJobs, quotas, uploads } from "./uploads/Schema.ts"

type Scope = { readonly app: string; readonly owner: PrincipalId }
const live = ({ app, owner }: Scope, now: number) =>
  and(eq(objects.app, app), eq(objects.owner, owner), liveObject(now))
// `<createdAt>.<id>` of the last row on the previous page.
const cursorPattern = /^(\d{1,16})\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/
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
 * Which live objects a page lists. A collection lists its files and their versions, or with `rootId` one file's
 * versions, or with `heads` only the newest version of each file. `rootId` alone lists a file's versions anywhere,
 * `sourceId` lists a file's derivatives, since generated previews belong to no collection, and `undefined` lists
 * every object of the scope.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Listing =
  | { readonly collectionId: string; readonly rootId?: ObjectId; readonly heads?: true }
  | { readonly rootId: ObjectId }
  | { readonly sourceId: ObjectId }
  | undefined

const later = alias(objects, "later")

const listed = (tx: Transaction, filter: Listing) => {
  if (!filter) return undefined
  if ("sourceId" in filter) return eq(objects.sourceId, filter.sourceId)
  if (!("collectionId" in filter)) return eq(objects.rootId, filter.rootId)

  const newer = tx.select({ id: later.id }).from(later).where(
    and(eq(later.previousId, objects.id), isNull(later.deletedAt))
  )

  return and(
    eq(objects.collectionId, filter.collectionId),
    filter.rootId ? eq(objects.rootId, filter.rootId) : isNull(objects.sourceId),
    filter.heads ? notExists(newer) : undefined
  )
}

/**
 * Pages live metadata newest first by `(createdAt desc, id)`. A file published while a caller pages sorts before the
 * cursor, so later pages never repeat one. `next` is an opaque cursor, `null` on the last page, and a cursor this
 * function did not return fails `Invalid`. The caller checks that a `rootId` or `sourceId` is in scope.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const page = Effect.fnUntraced(
  function*(
    tx: Transaction,
    scope: Scope,
    now: number,
    query: { readonly filter: Listing; readonly cursor?: string; readonly limit: number }
  ) {
    const { filter, cursor, limit } = query
    const position = cursor === undefined ? undefined : cursorPattern.exec(cursor)
    if (cursor !== undefined && !position) return yield* new Invalid({ field: "cursor" })

    const rows = yield* tx.select(metadata).from(objects).where(
      and(
        live(scope, now),
        listed(tx, filter),
        position
          ? or(
            lt(objects.createdAt, Number(position[1])),
            and(eq(objects.createdAt, Number(position[1])), gt(objects.id, position[2] as ObjectId))
          )
          : undefined
      )
    ).orderBy(desc(objects.createdAt), objects.id).limit(limit + 1)

    const items = rows.slice(0, limit)
    const last = items.at(-1)
    return { items, next: rows.length > limit && last ? last.createdAt + "." + last.id : null }
  }
)

/**
 * Resolves the newest live thumbnail of a file and its blob, as `lookup` does. Upload processing writes
 * `auto-preview` and a processing job writes `job-thumbnail`.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const thumbnail = Effect.fnUntraced(function*(tx: Transaction, scope: Scope, sourceId: ObjectId, now: number) {
  const [row] = yield* tx.select({ ...metadata, key: blobs.key, location: blobs.location }).from(objects).innerJoin(
    blobs,
    eq(objects.blobId, blobs.id)
  ).where(
    and(
      live(scope, now),
      eq(objects.sourceId, sourceId),
      inArray(objects.variant, ["auto-preview", "job-thumbnail"]),
      isNull(blobs.deletedAt)
    )
  ).orderBy(desc(objects.createdAt), objects.id).limit(1)
  return row
})

/**
 * Reports the quota, reservations and physical bytes still eligible for reclamation. Takes no lock, so it never waits
 * on an upload.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const statistics = Effect.fnUntraced(function*(tx: Transaction, scope: Scope) {
  const { app, owner } = scope
  const totals = (yield* inventory(tx, [app], owner))(app)
  const rows = yield* tx.select({ size: sum(blobs.bytes), deleted: blobs.deletedAt }).from(blobs).where(
    and(eq(blobs.app, app), eq(blobs.owner, owner), isNull(blobs.reclaimedAt))
  ).groupBy(blobs.deletedAt)
  return {
    ...totals,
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
          const references = yield* tx.$count(objects, and(eq(objects.blobId, file.blobId), isNull(objects.deletedAt)))
          if (!references) yield* tx.update(blobs).set({ deletedAt: now }).where(eq(blobs.id, file.blobId))
        }
      } else {
        if (change.collectionId === row.collectionId) return { ok: true }

        // The target collection's policy applies as it does on upload, under the same quota lock.
        const target = { app, owner, collectionId: change.collectionId }
        const retention = yield* checkCollection(tx, target, row.mediaType, row.bytes)
        const expiresAt = retention ? Math.min(row.expiresAt ?? Infinity, now + retention) : row.expiresAt
        yield* tx.update(objects).set({ collectionId: change.collectionId, expiresAt }).where(eq(objects.id, id))
      }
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
  // Acquire the same row locks as an upload before releasing the allocations. The quota rows go last, because the
  // usage triggers write them while the files below are retired.
  yield* tx.select({ owner: quotas.owner }).from(quotas).where(eq(quotas.app, app)).for("update")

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
  yield* tx.delete(quotas).where(eq(quotas.app, app))
})
