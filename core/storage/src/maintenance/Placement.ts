/**
 * Durable placement for managed files. Configure a bucket separately from switching writers.
 * @stability unstable
 * @since 0.0.1
 */
import { Database, type Transaction } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { and, count, eq, gt, isNull, lte, min, ne, or, sum } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { randomUUID } from "node:crypto"

import { StorageProvider } from "../provider/StorageProvider.ts"
import { blobs, uploads } from "../uploads/Schema.ts"
import { expire } from "../uploads/Uploads.ts"
import { MigrationError, prepare, switchLocation } from "./Migration.ts"
import { moves, placement } from "./Schema.ts"

const singleton = eq(placement.id, "files")
const conflict = Effect.failSync(() => new MigrationError({ reason: "Conflict" }))
const locked = Effect.fnUntraced(function*(tx: Transaction) {
  const [row] = yield* tx.select().from(placement).where(singleton).for("update")
  if (!row) return yield* conflict
  return row
})

/**
 * Reads where managed files live, the requested destination and the progress of a move. Fails `Conflict`
 * when the placement row is missing.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const placementStatus = Effect.fnUntraced(function*(tx: Transaction, now: number) {
  const storage = yield* StorageProvider
  const [row] = yield* tx.select().from(placement).where(singleton)
  const groups = yield* tx.select({ location: blobs.location, files: count(), bytes: sum(blobs.bytes).mapWith(Number) })
    .from(blobs).where(isNull(blobs.deletedAt)).groupBy(blobs.location)
  const [retained] = yield* tx.select({ total: count(), until: min(moves.retainUntil) }).from(moves)
    .where(and(ne(moves.state, "closed"), gt(moves.retainUntil, now)))

  if (!row) return yield* conflict

  const destination = storage.local ? row.destination : storage.primary

  return {
    enabled: Boolean(storage.local),
    attached: storage.locations.includes("primary"),
    destination,
    state: row.state,
    revision: row.revision,
    reason: row.reason,
    files: groups.map((group) => ({ ...group, bytes: group.bytes ?? 0 })),
    pending: yield* tx.$count(uploads, and(ne(uploads.location, destination), eq(uploads.state, "pending"))),
    retained: retained.total,
    until: retained.until
  }
})

/**
 * Starts moving managed files to `destination` when `revision` is current and no move runs. Fails `Conflict` on a
 * stale revision, a running move, an unavailable destination, or a move to the primary bucket
 * during a pending release.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const requestPlacement = Effect.fnUntraced(
  function*(tx: Transaction, revision: string, destination: "local" | "primary", now: number) {
    const storage = yield* StorageProvider
    if (!storage.local || !storage.locations.includes(destination)) return yield* conflict

    const current = yield* locked(tx)
    if (
      current.revision !== revision || current.state === "moving" ||
      ((current.blockedUntil ?? 0) > now && destination === "primary")
    ) return yield* conflict

    // Reverting a failed move releases only incomplete candidates. Switched files roll back by checksum.
    yield* tx.update(moves).set({ state: "closed" }).where(
      and(eq(moves.state, "copying"), eq(moves.source, destination))
    )
    yield* tx.update(placement).set({ revision: randomUUID(), destination, state: "moving", reason: null }).where(
      singleton
    )
  }
)

/**
 * Releases the primary bucket after every file is local. Without `releaseRevision`, it blocks moves to the
 * primary bucket for five minutes so the host can restart. With the placement revision that call wrote, it closes
 * the retained moves and deletes nothing in the old bucket. Fails `Conflict` while files, uploads or retained copies
 * still use the primary bucket.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const releaseStorage = Effect.fnUntraced(
  function*(tx: Transaction, now: number, releaseRevision?: string) {
    const row = yield* locked(tx)
    if (
      row.destination !== "local" || row.state !== "ready" ||
      (yield* tx.$count(blobs, and(eq(blobs.location, "primary"), isNull(blobs.deletedAt)))) ||
      (yield* tx.$count(uploads, and(eq(uploads.location, "primary"), isNull(uploads.cleanedAt)))) ||
      (yield* tx.$count(
        moves,
        and(eq(moves.state, "copying"), or(eq(moves.source, "primary"), eq(moves.destination, "primary")))
      ))
    ) return yield* conflict
    if (releaseRevision === undefined) {
      if (
        yield* tx.$count(
          moves,
          and(
            ne(moves.state, "closed"),
            gt(moves.retainUntil, now),
            or(eq(moves.source, "primary"), eq(moves.destination, "primary"))
          )
        )
      ) return yield* conflict
      // Prevent a concurrent move from scheduling remote writes while the host restarts.
      yield* tx.update(placement).set({ revision: randomUUID(), blockedUntil: now + 300_000 }).where(singleton)
      return
    }
    if (row.revision !== releaseRevision) return yield* conflict
    // A confirmed release never deletes anything in the old bucket.
    yield* tx.update(moves).set({ state: "closed" }).where(
      and(ne(moves.state, "closed"), or(eq(moves.source, "primary"), eq(moves.destination, "primary")))
    )
    yield* tx.update(placement).set({ revision: randomUUID() }).where(singleton)
  }
)

const relocate = Effect.fnUntraced(function*(id: string, destination: string, now: number) {
  const db = yield* Database
  const [previous] = yield* db.select().from(moves).where(and(eq(moves.blobId, id), eq(moves.state, "switched")))
  if (previous && previous.source === destination && (previous.retainUntil ?? 0) > now) {
    return yield* switchLocation(previous.id, true)
  }
  if (previous) {
    yield* db.update(moves).set({ state: "closed" }).where(and(eq(moves.id, previous.id), lte(moves.retainUntil, now)))
  }
  yield* switchLocation(yield* prepare(id, destination))
})

/**
 * Moves one batch of blobs toward the requested location. A request to move wakes the scheduler, so an idle or failed
 * move has no due time. While old uploads may still publish at the source, the move rechecks every 5 seconds.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const moveBatch = Effect.gen(function*() {
  const idle = Scheduler.Outcome.Idle({ next: undefined })
  const db = yield* Database
  const [row] = yield* db.select().from(placement).where(and(singleton, eq(placement.state, "moving")))
  if (!row) return idle
  const current = and(singleton, eq(placement.revision, row.revision), eq(placement.state, "moving"))
  const remaining = and(isNull(blobs.deletedAt), ne(blobs.location, row.destination))
  const selected = yield* db.select({ id: blobs.id }).from(blobs).where(remaining).orderBy(blobs.id).limit(16)
  for (const { id } of selected) {
    const result = yield* relocate(id, row.destination, yield* Clock.currentTimeMillis).pipe(Effect.result)
    if (result._tag === "Failure") {
      const error = result.failure
      const reason = error._tag === "ProviderError" || error instanceof MigrationError ? error.reason : "Unavailable"
      yield* db.update(placement).set({ state: "failed", reason }).where(current)
      return idle
    }
  }
  if (selected.length === 16) return Scheduler.Outcome.Worked()
  // Old reservations can still publish at their original location. Wait for them before marking the move done.
  const now = yield* Clock.currentTimeMillis
  const outstanding = and(ne(uploads.location, row.destination), isNull(uploads.cleanedAt))
  const expired = yield* db.select({ id: uploads.id }).from(uploads).where(
    and(outstanding, or(ne(uploads.state, "pending"), lte(uploads.expiresAt, now)))
  ).limit(16)
  for (const { id } of expired) {
    const done = yield* expire(id, now).pipe(Effect.result)
    if (done._tag === "Failure") {
      yield* db.update(placement).set({ state: "failed", reason: "Cleanup" }).where(current)
      return idle
    }
  }
  if (yield* db.$count(uploads, outstanding)) return Scheduler.Outcome.Idle({ next: now + 5000 })
  if (yield* db.$count(blobs, remaining)) return Scheduler.Outcome.Idle({ next: now + 5000 })

  yield* db.update(placement).set({ state: "ready" }).where(current)
  return idle
})
