/**
 * Quota accounting and serialization of concurrent reservations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { inLiterals } from "@envoyos/database/Columns"
import { Database, type Transaction } from "@envoyos/database/Database"
import type { Prune } from "@envoyos/database/Retention"
import { capacity } from "@envoyos/limits/Policy"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { and, eq, gt, inArray, isNull, lte, ne, or, sql, sum } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Clock, Effect, Metric } from "effect"
import type { SqlError } from "effect/sql/SqlError"

import { StorageConfig } from "../StorageConfig.ts"
import { nativeObjects, objects, quotas, uploads } from "./Schema.ts"

/**
 * Matches reservations that still hold quota. An expired reservation stops counting at its deadline,
 * even before a status check or the expiry target records the expiry. The state is a literal so the `upload_held`
 * partial index applies.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const heldReservation = (now: number) => and(inLiterals(uploads.state, ["pending"]), gt(uploads.expiresAt, now))

/**
 * Matches readable objects, which are the ones that count as stored. A temporary object stops at its expiry.
 *
 * @stability unstable
 * @category filters
 * @since 0.0.1
 */
export const liveObject = (now: number) =>
  and(isNull(objects.deletedAt), or(isNull(objects.expiresAt), gt(objects.expiresAt, now)))

// Temporary objects past their expiry that `storage.expireTemporary` has not deleted yet. The counter still holds
// their bytes. The set stays small, and the `object_expiry` partial index serves it.
const expiredTemporary = (now: number) => and(isNull(objects.deletedAt), lte(objects.expiresAt, now))

/**
 * Acquires the app and owner quota lock and returns the byte limit. The row is created without a limit when it is
 * missing, so there is always a row to lock.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const lockQuota = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: PrincipalId) {
  yield* tx.insert(quotas).values({ app, owner }).onConflictDoNothing()
  const [quota] = yield* tx.select({ limitBytes: quotas.limitBytes }).from(quotas).where(and(
    eq(quotas.app, app),
    eq(quotas.owner, owner)
  )).for("update")

  return quota.limitBytes ?? (yield* StorageConfig).quotaBytes
})

/**
 * Returns stored bytes and outstanding reservations separately. Stored bytes come from the quota counter, less
 * temporary objects already past their expiry. Reservations are pending uploads before their deadline and native
 * objects whose provider write has not finished. The cost does not grow with the number of stored objects.
 *
 * @stability unstable
 * @category getters
 * @since 0.0.1
 */
export const usage = Effect.fnUntraced(function*(tx: Transaction, app: string, owner: PrincipalId) {
  const now = yield* Clock.currentTimeMillis

  const [quota] = yield* tx.select({ stored: quotas.storedBytes }).from(quotas).where(and(
    eq(quotas.app, app),
    eq(quotas.owner, owner)
  ))
  const [expired] = yield* tx.select({ bytes: sum(objects.bytes) }).from(objects).where(and(
    eq(objects.app, app),
    eq(objects.owner, owner),
    expiredTemporary(now)
  ))
  const [reserved] = yield* tx.select({ bytes: sum(uploads.bytes) }).from(uploads).where(and(
    eq(uploads.app, app),
    eq(uploads.owner, owner),
    heldReservation(now)
  ))
  const [native] = yield* tx.select({ bytes: sum(nativeObjects.bytes) }).from(nativeObjects).where(and(
    eq(nativeObjects.app, app),
    eq(nativeObjects.owner, owner),
    inLiterals(nativeObjects.state, ["pending"])
  ))

  return {
    stored: (quota?.stored ?? 0) - Number(expired.bytes),
    reserved: Number(reserved.bytes) + Number(native.bytes)
  }
})

/**
 * Whether `bytes` more fit the quota `limit` of `app` and `owner`, counting stored bytes and held reservations. The
 * caller holds the quota lock from `lockQuota`, so no other admission can pass between this check and its write.
 *
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const fits = Effect.fnUntraced(
  function*(tx: Transaction, app: string, owner: PrincipalId, limit: number, bytes: number) {
    const { stored, reserved } = yield* usage(tx, app, owner)

    return !capacity({ scope: app, unit: "bytes", limit, settled: stored, held: reserved }, bytes).blocked
  }
)

/**
 * Reads limits and usage for the operator without creating quota rows or taking locks.
 *
 * @stability experimental
 * @category getters
 * @since 0.0.1
 */
export const inventory = Effect.fnUntraced(function*(tx: Transaction, apps: ReadonlyArray<string>, owner: PrincipalId) {
  const fallback = (yield* StorageConfig).quotaBytes
  const now = yield* Clock.currentTimeMillis

  const rows = yield* tx.select({ app: quotas.app, limit: quotas.limitBytes, stored: quotas.storedBytes })
    .from(quotas).where(and(eq(quotas.owner, owner), inArray(quotas.app, apps)))
  const expired = yield* tx.select({ app: objects.app, bytes: sum(objects.bytes) }).from(objects)
    .where(and(eq(objects.owner, owner), inArray(objects.app, apps), expiredTemporary(now)))
    .groupBy(objects.app)
  const reserved = yield* tx.select({ app: uploads.app, bytes: sum(uploads.bytes) }).from(uploads)
    .where(and(eq(uploads.owner, owner), inArray(uploads.app, apps), heldReservation(now)))
    .groupBy(uploads.app)
  const native = yield* tx.select({ app: nativeObjects.app, bytes: sum(nativeObjects.bytes) }).from(nativeObjects)
    .where(
      and(
        eq(nativeObjects.owner, owner),
        inArray(nativeObjects.app, apps),
        inLiterals(nativeObjects.state, ["pending"])
      )
    )
    .groupBy(nativeObjects.app)

  const quota = new Map(rows.map((row) => [row.app, row]))
  const lapsed = new Map(expired.map((row) => [row.app, Number(row.bytes)]))
  const pending = new Map(reserved.map((row) => [row.app, Number(row.bytes)]))
  for (const row of native) pending.set(row.app, (pending.get(row.app) ?? 0) + Number(row.bytes))

  return (app: string) => ({
    limit: quota.get(app)?.limit ?? fallback,
    stored: (quota.get(app)?.stored ?? 0) - (lapsed.get(app) ?? 0),
    reserved: pending.get(app) ?? 0
  })
})

const checkedScopes = 10

/**
 * Recounts the stored bytes of up to 10 quota rows chosen at random, sets `platform_storage_quota_drift_bytes` to the
 * total difference found and repairs each drifted row by writing the recount. Each row is recounted under its quota
 * lock, and every write that changes stored bytes takes that lock through the usage triggers, so the recount cannot
 * race a write. Returns the number of rows repaired. `before` and `limit` are unused: a pass checks one sample.
 *
 * @stability unstable
 * @category maintenance
 * @since 0.0.1
 */
export const checkUsage: Prune<EffectDrizzleQueryError | SqlError> = Effect.fn("Storage.checkUsage")(function*() {
  const db = yield* Database

  const drift = yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const sample = yield* tx.select({ app: quotas.app, owner: quotas.owner, stored: quotas.storedBytes })
        .from(quotas).orderBy(sql`random()`).limit(checkedScopes).for("update", { skipLocked: true })

      return yield* Effect.forEach(sample, ({ app, owner, stored }) =>
        Effect.gen(function*() {
          const [files] = yield* tx.select({ bytes: sum(objects.bytes) }).from(objects).where(and(
            eq(objects.app, app),
            eq(objects.owner, owner),
            isNull(objects.deletedAt)
          ))
          const [native] = yield* tx.select({ bytes: sum(nativeObjects.bytes) }).from(nativeObjects).where(and(
            eq(nativeObjects.app, app),
            eq(nativeObjects.owner, owner),
            ne(nativeObjects.state, "pending")
          ))
          const counted = Number(files.bytes) + Number(native.bytes)
          if (counted === stored) return 0

          yield* Effect.logWarning("Storage quota counter drifted", { app, stored, counted })
          yield* tx.update(quotas).set({ storedBytes: counted }).where(
            and(eq(quotas.app, app), eq(quotas.owner, owner))
          )
          return Math.abs(counted - stored)
        }))
    })
  )

  yield* Metric.update(
    Metric.gauge("platform_storage_quota_drift_bytes"),
    drift.reduce((total, bytes) => total + bytes, 0)
  )
  return drift.filter((bytes) => bytes > 0).length
})
