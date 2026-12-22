/**
 * Product-owned objects participate in the same limit as managed uploads.
 *
 * @stability experimental
 * @since 0.0.1
 */
import { blocked } from "@envoyos/database/Capabilities"
import type { Database, Transaction } from "@envoyos/database/Database"
import { capacity } from "@envoyos/limits/Policy"
import { Conflict, Forbidden } from "@envoyos/sdk/Errors"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { lockQuota, usage } from "./Quota.ts"
import { nativeObjects } from "./Schema.ts"

/**
 * Raised when a native write would exceed the owner's storage quota.
 *
 * @category errors
 * @stability experimental
 * @since 0.0.1
 */
export class NativeQuotaExceeded extends Schema.TaggedError<NativeQuotaExceeded>()("NativeQuotaExceeded", {}) {}

type Target = { readonly app: string; readonly owner: PrincipalId; readonly key: string }

const keyed = ({ app, owner, key }: Target) =>
  and(eq(nativeObjects.app, app), eq(nativeObjects.owner, owner), eq(nativeObjects.key, key))

// The usage trigger writes the quota row when a key's counted bytes change. Locking that row first keeps the order
// `charge` uses, quota then key, so two writers of one key cannot deadlock.
const underQuota = <A, E, R>(
  db: Database["Service"],
  { app, owner }: Target,
  write: (tx: Transaction) => Effect.Effect<A, E, R>
) => db.transaction((tx) => Effect.andThen(lockQuota(tx, app, owner), write(tx)))

/**
 * Reserves `bytes` under the owner's quota lock, then runs `write` with no transaction open. The reservation counts
 * as held until the write succeeds and a fenced update makes it live. A failed write releases the reservation, or
 * restores the previous size for a replacement. A key that already has a write or removal in flight fails `Conflict`
 * before `write` starts. If a removal takes the key while `write` runs, `undo` deletes the late object and the call
 * fails `Conflict`.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const charge = Effect.fnUntraced(function*<A, E, R, E2, R2>(
  db: Database["Service"],
  target: Target,
  bytes: number,
  write: Effect.Effect<A, E, R>,
  undo: Effect.Effect<void, E2, R2>
) {
  const { app, owner } = target
  const revision = randomUUID()
  const now = yield* Clock.currentTimeMillis

  const previous = yield* db.transaction((tx) => Effect.gen(function*() {
    const limit = yield* lockQuota(tx, app, owner)
    if (yield* blocked(tx, "storage", [app])) return yield* new Forbidden()

    const [existing] = yield* tx.select().from(nativeObjects).where(keyed(target)).for("update")
    if (existing && existing.state !== "live") return yield* new Conflict()

    const extra = bytes - (existing?.bytes ?? 0)
    if (extra > 0) {
      const { stored, reserved } = yield* usage(tx, app, owner)
      if (capacity({ scope: app, unit: "bytes", limit, settled: stored, held: reserved }, extra).blocked) {
        return yield* new NativeQuotaExceeded()
      }
    }

    const reservation = { bytes, state: "pending", revision, reservedAt: now } as const
    yield* tx.insert(nativeObjects).values({ ...target, ...reservation }).onConflictDoUpdate({
      target: [nativeObjects.app, nativeObjects.owner, nativeObjects.key],
      set: reservation
    })

    return existing
  }))

  const fence = and(keyed(target), eq(nativeObjects.state, "pending"), eq(nativeObjects.revision, revision))
  const release = underQuota(db, target, (tx) =>
    previous
      ? tx.update(nativeObjects).set({ bytes: previous.bytes, state: "live", revision: randomUUID() }).where(fence)
      : tx.delete(nativeObjects).where(fence))

  const result = yield* write.pipe(
    Effect.onError(() =>
      release.pipe(
        // The write already failed. A reservation left behind blocks the key until the owner removes it.
        Effect.catchCause((cause) => Effect.logWarning("Native reservation release failed", cause))
      )
    )
  )

  const [settled] = yield* underQuota(
    db,
    target,
    (tx) => tx.update(nativeObjects).set({ state: "live" }).where(fence).returning({ key: nativeObjects.key })
  )
  if (!settled) {
    yield* undo
    return yield* new Conflict()
  }

  return result
})

/**
 * Marks the key as deleting, runs `remove` with no transaction open, then drops the row if no newer reservation took
 * the key meanwhile. The bytes count as stored until the row is gone, so a failed removal can be retried. `remove`
 * runs even when no row exists, so a retry cleans up an object whose row is already gone.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const release = Effect.fnUntraced(function*<A, E, R>(
  db: Database["Service"],
  target: Target,
  remove: Effect.Effect<A, E, R>
) {
  const revision = randomUUID()
  yield* underQuota(
    db,
    target,
    (tx) => tx.update(nativeObjects).set({ state: "deleting", revision }).where(keyed(target))
  )

  const result = yield* remove

  yield* underQuota(db, target, (tx) =>
    tx.delete(nativeObjects).where(
      and(keyed(target), eq(nativeObjects.state, "deleting"), eq(nativeObjects.revision, revision))
    ))
  return result
})

/**
 * Releases a reservation whose write never settled, such as one left by a crash between the reservation and the
 * settle. The row is claimed only while it is still `pending` at `revision`, so a write that finished meanwhile keeps
 * its object. Once claimed, its bytes count as stored until `remove` finishes with no transaction open, and a late
 * settle of the abandoned write fails `Conflict` and removes its object. Returns whether the row was claimed.
 *
 * @category operations
 * @stability experimental
 * @since 0.0.1
 */
export const releaseStale = Effect.fnUntraced(function*<A, E, R>(
  db: Database["Service"],
  target: Target & { readonly revision: string },
  remove: Effect.Effect<A, E, R>
) {
  const revision = randomUUID()
  const [claimed] = yield* underQuota(
    db,
    target,
    (tx) =>
      tx.update(nativeObjects).set({ state: "deleting", revision }).where(and(
        keyed(target),
        eq(nativeObjects.state, "pending"),
        eq(nativeObjects.revision, target.revision)
      )).returning({ key: nativeObjects.key })
  )
  if (!claimed) return false

  yield* remove

  yield* underQuota(db, target, (tx) =>
    tx.delete(nativeObjects).where(
      and(keyed(target), eq(nativeObjects.state, "deleting"), eq(nativeObjects.revision, revision))
    ))
  return true
})
