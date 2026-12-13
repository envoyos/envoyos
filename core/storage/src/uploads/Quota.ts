/**
 * Quota accounting and serialization of concurrent reservations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { and, eq, inArray, isNull, sum } from "drizzle-orm"
import { Config, Effect, Schema } from "effect"

import { nativeObjects, objects, quotas, uploads } from "./Schema.ts"

const defaultQuota = Config.schema(
  Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  "ENVOYOS_STORAGE_QUOTA_BYTES"
).pipe(Config.withDefault(10 * 1024 ** 3))

/**
 * Acquires the app and owner quota lock and returns the byte limit.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const lockQuota = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: string) {
  const limitBytes = yield* defaultQuota

  yield* tx.insert(quotas).values({ app, owner, limitBytes }).onConflictDoNothing()
  const [quota] = yield* tx.select().from(quotas).where(and(
    eq(quotas.app, app),
    eq(quotas.owner, owner)
  )).for("update")

  return quota.limitBytes
})

/**
 * Totals stored bytes and outstanding upload reservations separately.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const usage = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: string) {
  const [stored] = yield* tx.select({ bytes: sum(objects.bytes) }).from(objects).where(and(
    eq(objects.app, app),
    eq(objects.owner, owner),
    isNull(objects.deletedAt)
  ))
  const [reserved] = yield* tx.select({ bytes: sum(uploads.bytes) }).from(uploads).where(and(
    eq(uploads.app, app),
    eq(uploads.owner, owner),
    eq(uploads.state, "pending")
  ))

  const native = yield* tx.select({ pending: nativeObjects.pending, bytes: sum(nativeObjects.bytes) }).from(
    nativeObjects
  ).where(and(
    eq(nativeObjects.app, app),
    eq(nativeObjects.owner, owner)
  )).groupBy(nativeObjects.pending)

  return {
    stored: Number(stored.bytes) + Number(native.find((row) => !row.pending)?.bytes ?? 0),
    reserved: Number(reserved.bytes) + Number(native.find((row) => row.pending)?.bytes ?? 0)
  }
})

/**
 * Reads limits for the operator without creating quota rows or blocking upload reservations.
 *
 * @stability experimental
 * @category getters
 * @since 0.0.1
 */
export const inventory = Effect.fnUntraced(function*(tx: Transaction, apps: ReadonlyArray<string>, owner: string) {
  const fallback = yield* defaultQuota
  const limits = tx.select({ app: quotas.app, limit: quotas.limitBytes }).from(quotas)
    .where(and(eq(quotas.owner, owner), inArray(quotas.app, apps)))
  const stored = tx.select({ app: objects.app, bytes: sum(objects.bytes).as("stored") }).from(objects)
    .where(and(eq(objects.owner, owner), inArray(objects.app, apps), isNull(objects.deletedAt)))
    .groupBy(objects.app)
  const reserved = tx.select({ app: uploads.app, bytes: sum(uploads.bytes).as("reserved") }).from(uploads)
    .where(and(eq(uploads.owner, owner), inArray(uploads.app, apps), eq(uploads.state, "pending")))
    .groupBy(uploads.app)
  const maximum = new Map((yield* limits).map((row) => [row.app, row.limit]))
  const committed = new Map((yield* stored).map((row) => [row.app, Number(row.bytes)]))
  const pending = new Map((yield* reserved).map((row) => [row.app, Number(row.bytes)]))
  const native = yield* tx.select({
    app: nativeObjects.app,
    pending: nativeObjects.pending,
    bytes: sum(nativeObjects.bytes)
  })
    .from(nativeObjects).where(and(eq(nativeObjects.owner, owner), inArray(nativeObjects.app, apps)))
    .groupBy(nativeObjects.app, nativeObjects.pending)
  for (const row of native) {
    const totals = row.pending ? pending : committed
    totals.set(row.app, (totals.get(row.app) ?? 0) + Number(row.bytes))
  }
  return (app: string) => ({
    limit: maximum.get(app) ?? fallback,
    stored: committed.get(app) ?? 0,
    reserved: pending.get(app) ?? 0
  })
})
