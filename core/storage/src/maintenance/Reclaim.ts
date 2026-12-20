/**
 * Scheduled retention targets that free storage: expired temporary files, abandoned uploads, deleted blobs, purged
 * catalogue rows, stale native reservations and keys no row references. Each target that calls the provider selects
 * in one short transaction, calls the provider with no transaction open and marks its rows in a second transaction
 * that rechecks them.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database } from "@envoyos/database/Database"
import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, notExists, or, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { Clock, Effect } from "effect"

import { mutate } from "../Objects.ts"
import { StorageProvider } from "../provider/StorageProvider.ts"
import { releaseStale } from "../uploads/Native.ts"
import { blobs, nativeObjects, objects, uploads } from "../uploads/Schema.ts"
import { expire } from "../uploads/Uploads.ts"
import { moves, pins } from "./Schema.ts"

const day = 86_400_000
const hour = 3_600_000

/**
 * The most provider objects one batch removes, so one batch stays short.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const providerBatch = 100

/**
 * How long after its last write an unreferenced generated key stays, so an upload or copy in flight keeps its key.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const orphanGrace = day

/**
 * Keys EnvoyOS generates for blobs and staging uploads: `<app>/objects/<uuid>` and `<app>/staging/<uuid>`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const generatedKey = /^[a-z0-9-]+\/(objects|staging)\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

// A pin marks a recovery checkpoint copying files. Nothing physical is removed while one is live.
const pinned = Effect.gen(function*() {
  const db = yield* Database
  return (yield* db.$count(pins, gt(pins.expiresAt, sql`extract(epoch from clock_timestamp()) * 1000`))) > 0
})

// Handles at most `limit` rows in batches of at most 100 provider objects, stopping at the first short batch. `batch`
// returns how many rows it handled, and each handled row leaves the selection, so the next batch moves on.
const inBatches = Effect.fnUntraced(
  function*<E, R>(limit: number, batch: (size: number) => Effect.Effect<number, E, R>) {
    let handled = 0

    while (handled < limit) {
      const size = Math.min(providerBatch, limit - handled)
      const count = yield* batch(size)
      handled += count

      if (count < size) break
    }

    return handled
  }
)

/**
 * The keys of `location` that a row still needs: a blob not yet reclaimed, a pending upload's staging or candidate
 * key, or either end of an open move. A deleted blob counts until `reclaimBlobs` frees it after the `files` window.
 * One query per table covers a whole page of keys.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const referencedKeys = Effect.fnUntraced(function*(location: string, keys: ReadonlyArray<string>) {
  if (!keys.length) return new Set<string>()

  const db = yield* Database
  const stored = yield* db.select({ key: blobs.key }).from(blobs).where(and(
    eq(blobs.location, location),
    inArray(blobs.key, [...keys]),
    isNull(blobs.reclaimedAt)
  ))
  const staged = yield* db.select({ key: uploads.key, candidate: uploads.candidateKey }).from(uploads).where(and(
    eq(uploads.location, location),
    inLiterals(uploads.state, ["pending"]),
    or(inArray(uploads.key, [...keys]), inArray(uploads.candidateKey, [...keys]))
  ))
  const moving = yield* db.select({
    source: moves.source,
    sourceKey: moves.sourceKey,
    destination: moves.destination,
    destinationKey: moves.destinationKey
  }).from(moves).where(and(
    ne(moves.state, "closed"),
    or(
      and(eq(moves.source, location), inArray(moves.sourceKey, [...keys])),
      and(eq(moves.destination, location), inArray(moves.destinationKey, [...keys]))
    )
  ))

  return new Set([
    ...stored.map((row) => row.key),
    ...staged.flatMap((row) => row.candidate ? [row.key, row.candidate] : [row.key]),
    ...moving.flatMap((row) => [
      ...row.source === location ? [row.sourceKey] : [],
      ...row.destination === location ? [row.destinationKey] : []
    ])
  ])
})

/**
 * Deletes temporary files whose expiry is at or before `before`, oldest first, through the same quota-locked delete
 * an owner uses. A blob loses its last reference there and waits for `reclaimBlobs`. Category: at expiry.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const expireTemporary = Effect.fn("Storage.expireTemporary")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const expired = yield* db.select({ id: objects.id, app: objects.app, owner: objects.owner }).from(objects).where(
      and(isNull(objects.deletedAt), lte(objects.expiresAt, before))
    ).orderBy(asc(objects.expiresAt)).limit(limit)

    // `mutate` rechecks the expiry under the quota lock, so a file moved to a longer-lived collection meanwhile stays.
    yield* Effect.forEach(expired, (row) => mutate(row, row.id, "delete", undefined, true), { discard: true })
    return expired.length
  }
)

/**
 * Expires pending uploads past their deadline and finishes the cleanup of terminal uploads, oldest deadline first, at
 * most 100 a batch. Cleanup aborts the provider multipart upload and removes the staging and candidate keys with no
 * transaction open, then records `cleanedAt`. Category: at expiry.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const expireUploads = Effect.fn("Storage.expireUploads")(
  function*(before: number, limit: number) {
    const db = yield* Database

    return yield* inBatches(limit, (size) =>
      Effect.gen(function*() {
        const due = yield* db.select({ id: uploads.id }).from(uploads).where(and(
          isNull(uploads.cleanedAt),
          or(ne(uploads.state, "pending"), lte(uploads.expiresAt, before))
        )).orderBy(asc(uploads.expiresAt)).limit(size)

        yield* Effect.forEach(due, ({ id }) => expire(id, before), { discard: true })
        return due.length
      }))
  }
)

/**
 * Removes the bytes of blobs deleted before `before` from their location and records `reclaimedAt`, oldest deletion
 * first, at most 100 a batch. Nothing is removed while a recovery checkpoint holds a live pin, and a blob whose key a
 * pending upload or an open move still names waits. A recovery point restores files from its archive, not from the
 * primary location, so freeing a deleted blob cannot break a restore. Category: `files`.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const reclaimBlobs = Effect.fn("Storage.reclaimBlobs")(
  function*(before: number, limit: number) {
    const db = yield* Database
    const provider = yield* StorageProvider
    if (yield* pinned) return 0

    const staging = db.select({ id: uploads.id }).from(uploads).where(and(
      eq(uploads.location, blobs.location),
      inLiterals(uploads.state, ["pending"]),
      or(eq(uploads.key, blobs.key), eq(uploads.candidateKey, blobs.key))
    ))
    const moving = db.select({ id: moves.id }).from(moves).where(and(
      ne(moves.state, "closed"),
      or(
        and(eq(moves.source, blobs.location), eq(moves.sourceKey, blobs.key)),
        and(eq(moves.destination, blobs.location), eq(moves.destinationKey, blobs.key))
      )
    ))

    return yield* inBatches(limit, (size) =>
      Effect.gen(function*() {
        const deleted = yield* db.select({ id: blobs.id, location: blobs.location, key: blobs.key }).from(blobs).where(
          and(isNull(blobs.reclaimedAt), lt(blobs.deletedAt, before), notExists(staging), notExists(moving))
        ).orderBy(asc(blobs.deletedAt)).limit(size)

        yield* Effect.forEach(deleted, (row) => provider.remove(row.location, row.key), {
          concurrency: 8,
          discard: true
        })

        if (deleted.length) {
          const now = yield* Clock.currentTimeMillis
          yield* db.update(blobs).set({ reclaimedAt: now }).where(and(
            inArray(blobs.id, deleted.map((row) => row.id)),
            isNull(blobs.reclaimedAt)
          ))
        }

        return deleted.length
      }))
  }
)

/**
 * Purges catalogue rows 7 days after their bytes were freed: file rows deleted before `before` minus 7 days whose blob
 * is reclaimed and that no live derivative names as its source, with their `events.revisions` rows, then blob rows
 * reclaimed before that cutoff that no file row references. A purged version's successors keep their history through
 * `previous_id SET NULL`, and its deleted derivatives and processing jobs go by cascade. Category: `files` plus 7 days.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const purgeRows = Effect.fn("Storage.purgeRows")(
  function*(before: number, limit: number) {
    const db = yield* Database
    const cutoff = before - 7 * day

    return yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const derivative = alias(objects, "derivative")
        const liveDerivative = tx.select({ id: derivative.id }).from(derivative).where(and(
          eq(derivative.sourceId, objects.id),
          isNull(derivative.deletedAt)
        ))
        const files = yield* tx.select({ id: objects.id }).from(objects).innerJoin(blobs, eq(blobs.id, objects.blobId))
          .where(and(
            lt(objects.deletedAt, cutoff),
            isNotNull(blobs.reclaimedAt),
            notExists(liveDerivative)
          ))
          .orderBy(asc(objects.deletedAt)).limit(limit).for("update", { of: objects, skipLocked: true })

        // The `revisions_purge` trigger drops each file's `events.revisions` row, cascaded derivatives included.
        if (files.length) yield* tx.delete(objects).where(inArray(objects.id, files.map((row) => row.id)))

        const referenced = tx.select({ id: objects.id }).from(objects).where(eq(objects.blobId, blobs.id))
        const unused = tx.select({ id: blobs.id }).from(blobs).where(and(
          lt(blobs.reclaimedAt, cutoff),
          notExists(referenced)
        )).orderBy(asc(blobs.reclaimedAt)).limit(limit).for("update", { skipLocked: true })
        const purged = yield* tx.delete(blobs).where(inArray(blobs.id, unused)).returning({ id: blobs.id })

        return files.length + purged.length
      })
    )
  }
)

/**
 * Releases native reservations still `pending` since before `before`, oldest first, at most 100 a batch: their write
 * crashed between the reservation and the settle. Each is claimed while still pending at the same revision, its
 * object removed with no transaction open, then its row deleted, which frees the held quota. Fixed window: the write
 * timeout.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const releaseNative = Effect.fn("Storage.releaseNative")(
  function*(before: number, limit: number) {
    const db = yield* Database
    const provider = yield* StorageProvider

    return yield* inBatches(limit, (size) =>
      Effect.gen(function*() {
        const stale = yield* db.select({
          app: nativeObjects.app,
          owner: nativeObjects.owner,
          key: nativeObjects.key,
          revision: nativeObjects.revision
        }).from(nativeObjects).where(and(
          inLiterals(nativeObjects.state, ["pending"]),
          lt(nativeObjects.reservedAt, before)
        )).orderBy(asc(nativeObjects.reservedAt)).limit(size)

        // A row that changed since the select is not claimed and is no longer stale, so it never comes back.
        yield* Effect.forEach(stale, (row) => releaseStale(db, row, provider.product(row.app).remove(row.key)), {
          discard: true
        })
        return stale.length
      }))
  }
)

/**
 * Whether a pass at `now` falls in the weekly sweep hour: Thursday 00:00 to 01:00 UTC, when the hours since the Unix
 * epoch are a multiple of 168. The retention pass runs hourly, so this makes the listing sweep weekly.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const isSweepHour = (now: number) => Math.floor(now / hour) % (7 * 24) === 0

/**
 * The weekly safety net for leaks the database never recorded. In the weekly sweep hour, closes moves whose
 * rollback window ended, then lists every location and removes generated keys last written over a day ago that no
 * row references, and aborts multipart uploads started over a day ago for such keys. One reference query per table
 * runs per listed page. A live recovery pin skips the listing. In any other hour it does nothing. Returns the number
 * of keys removed and uploads aborted.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const sweepOrphans = Effect.fn("Storage.sweepOrphans")(
  function*(_before: number, _limit: number) {
    const now = yield* Clock.currentTimeMillis
    if (!isSweepHour(now)) return 0

    yield* closeMoves(now)
    if (yield* pinned) return 0

    const provider = yield* StorageProvider
    let swept = 0

    for (const location of provider.locations) {
      let cursor: string | undefined
      do {
        const page = yield* provider.list(location, "", cursor)
        cursor = page.next

        const old = page.items.filter((item) => isGenerated(item.key) && item.modified <= now - orphanGrace)
        const busy = yield* referencedKeys(location, old.map((item) => item.key))
        const orphans = old.filter((item) => !busy.has(item.key))

        yield* Effect.forEach(orphans, (item) => provider.remove(location, item.key), { concurrency: 8, discard: true })
        swept += orphans.length
      } while (cursor)

      do {
        const page = yield* provider.pending(location, "", cursor)
        cursor = page.next

        const old = page.items.filter((item) => isGenerated(item.key) && item.modified <= now - orphanGrace)
        const busy = yield* referencedKeys(location, old.map((item) => item.key))
        const abandoned = old.filter((item) => !busy.has(item.key))

        yield* Effect.forEach(abandoned, (item) => provider.abort(location, item.key, item.uploadId), {
          concurrency: 8,
          discard: true
        })
        swept += abandoned.length
      } while (cursor)
    }

    return swept
  }
)

// Native product keys live under `products/` and are released through their rows, never by listing.
const isGenerated = (key: string) => !key.startsWith("products/") && generatedKey.test(key)

// A move past its rollback window, or a copy for a blob deleted over a day ago, no longer protects its keys.
const closeMoves = Effect.fnUntraced(function*(now: number) {
  const db = yield* Database
  const deleted = db.select({ id: blobs.id }).from(blobs).where(lte(blobs.deletedAt, now - orphanGrace))

  yield* db.update(moves).set({ state: "closed" }).where(and(
    ne(moves.state, "closed"),
    or(
      lte(moves.retainUntil, now),
      and(eq(moves.state, "copying"), inArray(moves.blobId, deleted))
    )
  ))
})
