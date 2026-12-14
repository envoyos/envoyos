/**
 * Immutable references and owner-readable file metadata at a PostgreSQL recovery boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { operations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { pins } from "@envoyos/storage/maintenance/Schema"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { eq, lte, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { exportRecords, records } from "./Exports.ts"

const identifier = Schema.String.check(Schema.isUUID())

/**
 * Lowercase SHA-256 for immutable object and inventory identities.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const digest = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))

const file = Schema.Struct({
  id: identifier,
  app: Schema.NonEmptyString,
  owner: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  mediaType: Schema.NonEmptyString,
  rootId: identifier,
  version: Schema.Int,
  previousId: Schema.NullOr(identifier),
  sourceId: Schema.NullOr(identifier),
  variant: Schema.NullOr(Schema.String),
  collectionId: Schema.NullOr(identifier),
  createdAt: Schema.Int,
  expiresAt: Schema.NullOr(Schema.Int),
  deletedAt: Schema.NullOr(Schema.Int),
  blobId: identifier,
  location: Schema.NonEmptyString,
  key: Schema.NonEmptyString,
  sha256: digest,
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  path: Schema.Array(Schema.String)
})

/**
 * A private export of the file catalogue. Deleted versions retain metadata only.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const inventory = Schema.Struct({
  format: Schema.Literal(1),
  targetTime: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/)),
  lsn: Schema.String.check(Schema.isPattern(/^[0-9A-F]+\/[0-9A-F]+$/)),
  files: Schema.Array(file),
  products: Schema.optionalKey(Schema.Array(Schema.Struct({
    app: Schema.NonEmptyString,
    key: Schema.NonEmptyString,
    contentType: Schema.NonEmptyString,
    sha256: digest,
    bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
  }))),
  records
})

/**
 * Incomplete coverage. Keep affected IDs in the private recovery process.
 *
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class InventoryError extends Schema.TaggedError<InventoryError>()("InventoryError", {
  reason: Schema.Literals(["Invalid", "Mismatch", "Missing", "Integrity", "Conflict"]),
  ids: Schema.Array(identifier)
}) {}

/**
 * Read the stable catalogue in the same order on capture and on a restored database.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogue = Effect.fnUntraced(function*(tx: Transaction) {
  const rows = yield* tx.select({ object: objects, blob: blobs }).from(objects).leftJoin(
    blobs,
    eq(objects.blobId, blobs.id)
  )
    .orderBy(objects.id)

  const files: Array<typeof file.Type> = []

  for (const { object, blob } of rows) {
    if (
      !blob || blob.app !== object.app || blob.owner !== object.owner || blob.sha256 !== object.sha256 ||
      blob.bytes !== object.bytes ||
      (object.deletedAt === null && (blob.deletedAt !== null || blob.reclaimedAt !== null))
    ) return yield* new InventoryError({ reason: "Mismatch", ids: [object.id] })

    const path = [object.app, ...(object.collectionId ? [object.collectionId] : []), object.name]

    files.push({ ...object, location: blob.location, key: blob.key, path })
  }

  return files
})

/**
 * Hold table locks only while establishing the recovery boundary. A time-limited pin covers the copy.
 *
 * @stability unstable
 * @category resource management
 * @since 0.0.1
 */
export const checkpoint = Effect.fnUntraced(
  function*<A, E, R>(use: (snapshot: typeof inventory.Type) => Effect.Effect<A, E, R>) {
    const db = yield* Database
    const id = randomUUID()
    const now = sql`floor(extract(epoch from clock_timestamp()) * 1000)::bigint`

    const snapshot = db.transaction((tx) => Effect.gen(function*() {
      yield* tx.execute(sql`set local lock_timeout = '5s'`)
      yield* tx.execute(sql`lock table ${blobs}, ${objects} in share mode`)

      yield* tx.delete(pins).where(lte(pins.expiresAt, now))
      yield* tx.insert(pins).values({ id, expiresAt: sql`${now} + 43200000` })

      const exported = yield* exportRecords(tx)
      // A staged deployment may already have applied SQL for a different release.
      yield* tx.execute(sql`lock table ${operations} in share mode`)
      const [pending] = yield* tx.select({ operation: operations.operation }).from(operations).limit(1)
      if (pending) return yield* new InventoryError({ reason: "Conflict", ids: [] })
      const [point] = yield* tx.select({
        targetTime: sql<string>`to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        lsn: sql<string>`pg_current_wal_insert_lsn()::text`
      }).from(pins).where(eq(pins.id, id))

      const files = yield* catalogue(tx)

      return { format: 1, ...point, files, records: exported } as const
    }))

    return yield* Effect.acquireUseRelease(
      snapshot,
      (value) => use(value).pipe(Effect.timeout("10 hours")),
      () => db.delete(pins).where(eq(pins.id, id)).pipe(Effect.orDie)
    )
  }
)
