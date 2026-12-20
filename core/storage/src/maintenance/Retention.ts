/**
 * Retention targets for storage delivery and cleanup bookkeeping. Soft-deleted objects and blobs are not pruned here.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Database } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { and, eq, inArray, lt, ne } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Effect } from "effect"

import { uploads } from "../uploads/Schema.ts"
import { events, moves } from "./Schema.ts"

/**
 * Deletes storage events published before `before`, oldest first. An unpublished event has no `publishedAt`, so it
 * stays until it is delivered.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneEvents: Prune<EffectDrizzleQueryError> = Effect.fn("Storage.pruneEvents")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: events.id }).from(events).where(lt(events.publishedAt, before))
      .orderBy(events.publishedAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(events).where(inArray(events.id, batch)).returning({ id: events.id })
    return deleted.length
  }
)

/**
 * Deletes upload reservations cleaned up before `before`, oldest first. Their parts go by cascade. A pending upload
 * is never cleaned, and a cleaned upload has already released its provider objects.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneUploads: Prune<EffectDrizzleQueryError> = Effect.fn("Storage.pruneUploads")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: uploads.id }).from(uploads).where(and(
      ne(uploads.state, "pending"),
      lt(uploads.cleanedAt, before)
    )).orderBy(uploads.cleanedAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(uploads).where(inArray(uploads.id, batch)).returning({ id: uploads.id })
    return deleted.length
  }
)

/**
 * Deletes closed blob moves created before `before`, oldest first. A move has no close time, so creation is the clock.
 * An open move still tracks a copy that reconciliation may reclaim, so it stays.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const pruneMoves: Prune<EffectDrizzleQueryError> = Effect.fn("Storage.pruneMoves")(
  function*(before: number, limit: number) {
    const db = yield* Database

    const batch = db.select({ id: moves.id }).from(moves).where(and(
      eq(moves.state, "closed"),
      lt(moves.createdAt, before)
    )).orderBy(moves.createdAt).limit(limit).for("update", { skipLocked: true })

    const deleted = yield* db.delete(moves).where(inArray(moves.id, batch)).returning({ id: moves.id })
    return deleted.length
  }
)
