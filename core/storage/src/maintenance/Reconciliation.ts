/**
 * Comparison of live file references with physical objects before cleanup.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, gt, isNull, lte, ne, or, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"

import { mutate } from "../Objects.ts"
import { ProviderError, StorageProvider } from "../provider/StorageProvider.ts"
import { blobs, objects, uploads } from "../uploads/Schema.ts"
import { expire } from "../uploads/Uploads.ts"
import { moves, pins } from "./Schema.ts"

const grace = 86400000
const generated = /^[a-z0-9-]+\/(objects|staging)\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

const protectedKey = Effect.fnUntraced(function*(location: string, key: string, now: number) {
  const db = yield* Database
  const pinned = yield* db.$count(pins, gt(pins.expiresAt, sql`extract(epoch from clock_timestamp()) * 1000`))

  if (pinned) return true

  const [attempt] = yield* db.select({ id: uploads.id }).from(uploads).where(
    and(
      eq(uploads.location, location),
      eq(uploads.state, "pending"),
      or(eq(uploads.key, key), eq(uploads.candidateKey, key))
    )
  ).limit(1)
  if (attempt) return true

  // A candidate can become a live blob between these two reads.
  const [blob] = yield* db.select({ deleted: blobs.deletedAt }).from(blobs).where(
    and(eq(blobs.location, location), eq(blobs.key, key))
  )
  if (blob && (blob.deleted === null || blob.deleted > now - grace)) return true
  return (yield* db.$count(
    moves,
    and(
      ne(moves.state, "closed"),
      or(
        and(eq(moves.source, location), eq(moves.sourceKey, key)),
        and(eq(moves.destination, location), eq(moves.destinationKey, key))
      )
    )
  )) > 0
})

/**
 * Reports storage inconsistencies. Cleanup requires an explicit request to apply changes.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const reconcile = Effect.fn("Storage.reconcile")(function*(app: string, apply = false) {
  const provider = yield* StorageProvider
  if (!provider.locations.length) return yield* new ProviderError({ reason: "Unavailable" })
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const report = {
    expired: 0,
    cleanup: 0,
    temporary: 0,
    retired: 0,
    missing: 0,
    wrongSize: 0,
    orphans: 0,
    abandoned: 0,
    reclaimable: 0,
    removed: 0,
    reclaimed: 0,
    aborted: 0,
    missingIds: Array<string>()
  }

  const attempts = yield* db.select({ id: uploads.id, state: uploads.state }).from(uploads).where(
    and(
      eq(uploads.app, app),
      isNull(uploads.cleanedAt),
      or(ne(uploads.state, "pending"), lte(uploads.expiresAt, now - grace))
    )
  )
  for (const row of attempts) {
    if (row.state === "pending") report.expired++
    else report.cleanup++
    if (apply) yield* expire(row.id, now)
  }

  const temporary = yield* db.select({ id: objects.id, owner: objects.owner }).from(objects).where(
    and(eq(objects.app, app), isNull(objects.deletedAt), lte(objects.expiresAt, now))
  )
  for (const row of temporary) {
    report.temporary++
    if (apply) yield* mutate({ app, owner: row.owner }, row.id, "delete", undefined, true)
  }

  const retired = yield* db.select({ id: moves.id, state: moves.state }).from(moves).innerJoin(
    blobs,
    eq(moves.blobId, blobs.id)
  ).where(
    and(
      eq(blobs.app, app),
      ne(moves.state, "closed"),
      or(lte(moves.retainUntil, now), and(eq(moves.state, "copying"), lte(blobs.deletedAt, now - grace)))
    )
  )
  for (const row of retired) {
    report.retired++
    if (apply) {
      yield* db.update(moves).set({ state: "closed" }).where(and(eq(moves.id, row.id), eq(moves.state, row.state)))
    }
  }

  for (const location of provider.locations) {
    const stored = yield* db.select().from(blobs).where(
      and(eq(blobs.location, location), eq(blobs.app, app), isNull(blobs.reclaimedAt))
    )
    const remaining = new Map(stored.map((row) => [row.key, row]))
    let cursor: string | undefined
    do {
      const page = yield* provider.list(location, app + "/", cursor)
      cursor = page.next
      for (const item of page.items) {
        const row = remaining.get(item.key)
        remaining.delete(item.key)
        if (row?.deletedAt === null) {
          if (row.bytes !== item.size) report.wrongSize++
          continue
        }
        if (!generated.test(item.key) || (yield* protectedKey(location, item.key, now))) continue
        report.orphans++
        if (item.modified > now - grace) continue
        report.reclaimable += item.size
        if (!apply || (yield* protectedKey(location, item.key, now))) continue
        yield* provider.remove(location, item.key)
        if (row) yield* db.update(blobs).set({ reclaimedAt: now }).where(eq(blobs.id, row.id))
        report.removed++
        report.reclaimed += item.size
      }
    } while (cursor)
    for (const row of remaining.values()) {
      if (row.deletedAt !== null) {
        if (apply && row.deletedAt <= now - grace && !(yield* protectedKey(location, row.key, now))) {
          yield* db.update(blobs).set({ reclaimedAt: now }).where(eq(blobs.id, row.id))
        }
        continue
      }
      report.missing++
      report.missingIds.push(row.id)
    }

    do {
      const page = yield* provider.pending(location, app + "/", cursor)
      cursor = page.next
      for (const item of page.items) {
        if (
          !generated.test(item.key) || item.modified > now - grace || (yield* protectedKey(location, item.key, now))
        ) continue
        report.abandoned++
        if (apply) {
          yield* provider.abort(location, item.key, item.uploadId)
          report.aborted++
        }
      }
    } while (cursor)
  }
  return report
})
