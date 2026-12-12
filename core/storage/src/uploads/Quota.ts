/**
 * Quota accounting and serialization of concurrent reservations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { Transaction } from "@envoyos/database/Database"
import { and, eq, isNull, sum } from "drizzle-orm"
import { Config, Effect, Schema } from "effect"

import { objects, quotas, uploads } from "./Schema.ts"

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

  return { stored: Number(stored.bytes), reserved: Number(reserved.bytes) }
})
