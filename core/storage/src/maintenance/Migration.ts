/**
 * Verified movement of stored objects between configured locations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import { and, eq, isNull, lte, ne } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { event } from "../Contract.ts"
import { StorageProvider } from "../provider/StorageProvider.ts"
import { blobs } from "../uploads/Schema.ts"
import { moves } from "./Schema.ts"

/**
 * A rejected blob relocation or rollback.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class MigrationError extends Schema.TaggedError<MigrationError>()("StorageMigrationError", {
  reason: Schema.Literals(["Conflict", "Integrity", "Expired", "InvalidLocation"]),
  blob: Schema.optionalKey(Schema.String)
}) {}

const retention = 7 * 86400000

/**
 * Reserves a move to a configured destination before any bytes change location.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const prepare = Effect.fn("Storage.prepare")(function*(blobId: string, destination: string) {
  const db = yield* Database
  const provider = yield* StorageProvider
  if (!provider.locations.includes(destination)) return yield* new MigrationError({ reason: "InvalidLocation" })

  return yield* db.transaction((tx) => Effect.gen(function*() {
    const [row] = yield* tx.select().from(blobs).where(and(eq(blobs.id, blobId), isNull(blobs.deletedAt))).for("update")
    if (!row) return yield* new MigrationError({ reason: "Conflict", blob: blobId })

    const [pending] = yield* tx.select().from(moves).where(and(eq(moves.blobId, blobId), ne(moves.state, "closed")))
    // A rolled-back move only retains the unused destination copy, so a new move supersedes it.
    if (pending?.state === "rolledBack") {
      yield* tx.update(moves).set({ state: "closed" }).where(
        and(eq(moves.id, pending.id), eq(moves.state, "rolledBack"))
      )
    } else if (pending) {
      if (pending.destination !== destination || pending.state !== "copying") {
        return yield* new MigrationError({ reason: "Conflict", blob: blobId })
      }
      return pending.id
    }
    if (row.location === destination) return yield* new MigrationError({ reason: "Conflict", blob: blobId })

    const id = randomUUID()
    yield* tx.insert(moves).values({
      id,
      blobId,
      source: row.location,
      sourceKey: row.key,
      destination,
      destinationKey: row.app + "/objects/" + id,
      state: "copying",
      createdAt: yield* Clock.currentTimeMillis
    })
    return id
  }))
})

/**
 * Verifies the target copy before changing the location read by clients.
 *
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const switchLocation = Effect.fn("Storage.switchLocation")(
  function*(id: string, rollback = false, apply = true) {
    const db = yield* Database
    const provider = yield* StorageProvider
    const [result] = yield* db.select({ move: moves, blob: blobs }).from(moves).innerJoin(
      blobs,
      eq(moves.blobId, blobs.id)
    ).where(eq(moves.id, id))
    if (!result) return yield* new MigrationError({ reason: "Conflict" })
    const { move, blob } = result
    const state = rollback ? "rolledBack" : "switched"
    if (move.state === state) return
    if (move.state !== (rollback ? "switched" : "copying") || blob.deletedAt !== null) {
      return yield* new MigrationError({ reason: "Conflict", blob: blob.id })
    }
    const key = rollback ? move.sourceKey : move.destinationKey
    const location = rollback ? move.source : move.destination

    if (rollback && (move.retainUntil ?? 0) <= (yield* Clock.currentTimeMillis)) {
      return yield* new MigrationError({ reason: "Expired", blob: blob.id })
    }
    if (!apply) return
    if (!rollback) {
      const exists = yield* provider.head(location, key).pipe(
        Effect.catch((e) => e.reason === "Missing" ? Effect.succeed(undefined) : Effect.fail(e))
      )
      if (!exists) yield* provider.copy(move.source, move.sourceKey, location, key, blob.bytes)
    }
    const verified = yield* provider.verify(location, key)
    if (verified.size !== blob.bytes || verified.sha256 !== blob.sha256) {
      return yield* new MigrationError({ reason: "Integrity", blob: blob.id })
    }

    yield* db.transaction((tx) => Effect.gen(function*() {
      const now = yield* Clock.currentTimeMillis
      if (rollback && (move.retainUntil ?? 0) <= now) {
        return yield* new MigrationError({ reason: "Expired", blob: blob.id })
      }
      const [updated] = yield* tx.update(blobs).set({ location, key }).where(
        and(
          eq(blobs.id, blob.id),
          eq(blobs.location, rollback ? move.destination : move.source),
          eq(blobs.key, rollback ? move.destinationKey : move.sourceKey),
          isNull(blobs.deletedAt)
        )
      ).returning({ id: blobs.id })
      if (!updated) return yield* new MigrationError({ reason: "Conflict", blob: blob.id })

      const [changed] = yield* tx.update(moves).set({ state, retainUntil: now + retention }).where(
        and(eq(moves.id, id), eq(moves.state, move.state))
      ).returning({ id: moves.id })
      if (!changed) return yield* new MigrationError({ reason: "Conflict", blob: blob.id })
      yield* event(
        tx,
        blob.app,
        blob.owner,
        rollback ? "storage.location.rolledBack" : "storage.location.switched",
        blob.id,
        now
      )
    }))
  }
)

/**
 * Lists recorded blob moves for one application.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const history = Effect.fn("Storage.history")(function*(app: string) {
  const db = yield* Database
  return yield* db.select({
    move: moves.id,
    blob: moves.blobId,
    source: moves.source,
    destination: moves.destination,
    state: moves.state,
    retainUntil: moves.retainUntil
  }).from(moves).innerJoin(blobs, eq(blobs.id, moves.blobId)).where(eq(blobs.app, app)).orderBy(moves.createdAt)
})

/**
 * Plans or applies moves of eligible blobs to the selected location.
 *
 * @stability unstable
 * @category running
 * @since 0.0.1
 */
export const migrate = Effect.fn("Storage.migrate")(
  function*(app: string, destination: string, days: number, apply: boolean) {
    const db = yield* Database
    const provider = yield* StorageProvider
    if (!provider.locations.includes(destination)) return yield* new MigrationError({ reason: "InvalidLocation" })
    const cutoff = (yield* Clock.currentTimeMillis) - days * 86400000
    const selected = yield* db.select({ id: blobs.id, bytes: blobs.bytes }).from(blobs).where(
      and(eq(blobs.app, app), isNull(blobs.deletedAt), ne(blobs.location, destination), lte(blobs.createdAt, cutoff))
    )
    const results: Array<{ blob: string; bytes: number; move?: string }> = []
    for (const row of selected) {
      if (!apply) {
        results.push({ blob: row.id, bytes: row.bytes })
        continue
      }
      const move = yield* prepare(row.id, destination)
      yield* switchLocation(move)
      results.push({ blob: row.id, bytes: row.bytes, move })
    }
    return results
  }
)
