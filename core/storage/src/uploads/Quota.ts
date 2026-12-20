/**
 * Quota accounting and serialization of concurrent reservations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, isNull, or, sql, sum } from "drizzle-orm"
import { Clock, Config, Effect, Schema } from "effect"

import { nativeObjects, objects, quotas, uploads } from "./Schema.ts"

const defaultQuota = Config.schema(
  Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  "STORAGE_QUOTA_BYTES"
).pipe(Config.withDefault(10 * 1024 ** 3))

/**
 * Matches reservations that still hold quota. An expired reservation stops counting at its deadline,
 * even before a status check or reconciliation records the expiry.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const heldReservation = (now: number) => and(eq(uploads.state, "pending"), gt(uploads.expiresAt, now))

/**
 * Matches readable objects, which are the ones that count as stored. A temporary object stops at its expiry.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const liveObject = (now: number) =>
  and(isNull(objects.deletedAt), or(isNull(objects.expiresAt), gt(objects.expiresAt, now)))

// A native object counts as reserved while its provider write runs, and as stored once live or while deleting.
const pendingNative = sql<number>`case when ${nativeObjects.state} = 'pending' then ${nativeObjects.bytes} else 0 end`

/**
 * Acquires the app and owner quota lock and returns the byte limit.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const lockQuota = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: PrincipalId) {
  const limitBytes = yield* defaultQuota

  yield* tx.insert(quotas).values({ app, owner, limitBytes }).onConflictDoNothing()
  const [quota] = yield* tx.select().from(quotas).where(and(
    eq(quotas.app, app),
    eq(quotas.owner, owner)
  )).for("update")

  return quota.limitBytes
})

/**
 * Totals stored bytes and outstanding reservations separately. Reservations include native objects whose provider
 * write has not finished.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const usage = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: PrincipalId) {
  const now = yield* Clock.currentTimeMillis

  const [stored] = yield* tx.select({ bytes: sum(objects.bytes) }).from(objects).where(and(
    eq(objects.app, app),
    eq(objects.owner, owner),
    liveObject(now)
  ))
  const [reserved] = yield* tx.select({ bytes: sum(uploads.bytes) }).from(uploads).where(and(
    eq(uploads.app, app),
    eq(uploads.owner, owner),
    heldReservation(now)
  ))

  const [native] = yield* tx.select({
    stored: sum(nativeObjects.bytes),
    pending: sum(pendingNative)
  }).from(nativeObjects).where(and(
    eq(nativeObjects.app, app),
    eq(nativeObjects.owner, owner)
  ))

  return {
    stored: Number(stored.bytes) + Number(native.stored) - Number(native.pending),
    reserved: Number(reserved.bytes) + Number(native.pending)
  }
})

/**
 * Reads limits for the operator without creating quota rows or blocking upload reservations.
 *
 * @stability experimental
 * @category getters
 * @since 0.0.1
 */
export const inventory = Effect.fnUntraced(function*(tx: Transaction, apps: ReadonlyArray<string>, owner: PrincipalId) {
  const fallback = yield* defaultQuota
  const now = yield* Clock.currentTimeMillis

  const limits = tx.select({ app: quotas.app, limit: quotas.limitBytes }).from(quotas)
    .where(and(eq(quotas.owner, owner), inArray(quotas.app, apps)))
  const stored = tx.select({ app: objects.app, bytes: sum(objects.bytes).as("stored") }).from(objects)
    .where(and(eq(objects.owner, owner), inArray(objects.app, apps), liveObject(now)))
    .groupBy(objects.app)
  const reserved = tx.select({ app: uploads.app, bytes: sum(uploads.bytes).as("reserved") }).from(uploads)
    .where(and(eq(uploads.owner, owner), inArray(uploads.app, apps), heldReservation(now)))
    .groupBy(uploads.app)
  const maximum = new Map((yield* limits).map((row) => [row.app, row.limit]))
  const committed = new Map((yield* stored).map((row) => [row.app, Number(row.bytes)]))
  const pending = new Map((yield* reserved).map((row) => [row.app, Number(row.bytes)]))
  const native = yield* tx.select({
    app: nativeObjects.app,
    bytes: sum(nativeObjects.bytes),
    pending: sum(pendingNative)
  })
    .from(nativeObjects).where(and(eq(nativeObjects.owner, owner), inArray(nativeObjects.app, apps)))
    .groupBy(nativeObjects.app)
  for (const row of native) {
    committed.set(row.app, (committed.get(row.app) ?? 0) + Number(row.bytes) - Number(row.pending))
    pending.set(row.app, (pending.get(row.app) ?? 0) + Number(row.pending))
  }
  return (app: string) => ({
    limit: maximum.get(app) ?? fallback,
    stored: committed.get(app) ?? 0,
    reserved: pending.get(app) ?? 0
  })
})
