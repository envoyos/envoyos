/**
 * Immutable references and owner-readable file metadata at a PostgreSQL recovery boundary.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { operations } from "@envoyos/applications/Schema"
import { Database, type Transaction } from "@envoyos/database/Database"
import { ObjectId, Uuid } from "@envoyos/sdk/Identifiers"
import { pins } from "@envoyos/storage/maintenance/Schema"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { asc, eq, gt, lte, sql } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { exportRecords, records } from "./Exports.ts"

/**
 * Lowercase SHA-256 for immutable object and inventory identities.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const digest = Schema.String.check(Schema.isPattern(/^[0-9a-f]{64}$/))

/**
 * One file version in the catalogue, with the physical blob that holds its bytes.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const file = Schema.Struct({
  id: Uuid,
  app: Schema.NonEmptyString,
  owner: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  mediaType: Schema.NonEmptyString,
  rootId: Uuid,
  version: Schema.Int,
  previousId: Schema.NullOr(Uuid),
  sourceId: Schema.NullOr(Uuid),
  variant: Schema.NullOr(Schema.String),
  collectionId: Schema.NullOr(Uuid),
  createdAt: Schema.Int,
  expiresAt: Schema.NullOr(Schema.Int),
  deletedAt: Schema.NullOr(Schema.Int),
  blobId: Uuid,
  location: Schema.NonEmptyString,
  key: Schema.NonEmptyString,
  sha256: digest,
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
  path: Schema.Array(Schema.String)
})

const targetTime = Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/))

const lsn = Schema.String.check(Schema.isPattern(/^[0-9A-F]+\/[0-9A-F]+$/))

const product = Schema.Struct({
  app: Schema.NonEmptyString,
  key: Schema.NonEmptyString,
  contentType: Schema.NonEmptyString,
  sha256: digest,
  bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
})

/**
 * Files per inventory segment. Restore holds one segment in memory at a time.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const segmentFiles = 10_000

/**
 * One encrypted slice of the file catalogue, stored under the SHA-256 of its ciphertext.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const segment = Schema.Struct({
  format: Schema.Literal(2),
  files: Schema.Array(file)
})

/**
 * The inventory header. It lists the segment digests in catalogue order. The trusted recovery record names the
 * header digest, so the header authenticates every segment. Deleted versions retain metadata only.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const inventory = Schema.Struct({
  format: Schema.Literal(2),
  targetTime,
  lsn,
  segments: Schema.Array(Schema.Struct({
    digest,
    count: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
    bytes: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
  })),
  products: Schema.Array(product),
  records
})

/**
 * The catalogue and records at a recovery boundary, held in memory while capture copies the objects.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const snapshot = Schema.Struct({
  targetTime,
  lsn,
  files: Schema.Array(file),
  products: Schema.optionalKey(Schema.Array(product)),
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
  reason: Schema.Literals(["Invalid", "Mismatch", "Missing", "Integrity", "Conflict", "TooLarge"]),
  ids: Schema.Array(Uuid)
}) {}

/**
 * Read the stable catalogue in the same order on capture and on a restored database. A page reads `limit` rows
 * after the object ID `after`, so a restore compares one segment at a time.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogue = Effect.fnUntraced(function*(
  tx: Transaction,
  page?: { readonly after?: string | undefined; readonly limit: number }
) {
  const query = tx.select({ object: objects, blob: blobs }).from(objects).leftJoin(
    blobs,
    eq(objects.blobId, blobs.id)
  )
    .where(page?.after === undefined ? undefined : gt(objects.id, ObjectId.make(page.after)))
    .orderBy(asc(objects.id))
  const rows = yield* (page ? query.limit(page.limit) : query)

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
  function*<A, E, R>(use: (boundary: typeof snapshot.Type) => Effect.Effect<A, E, R>) {
    const db = yield* Database
    const id = randomUUID()
    const now = sql`floor(extract(epoch from clock_timestamp()) * 1000)::bigint`

    const boundary = db.transaction((tx) => Effect.gen(function*() {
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

      return { ...point, files, records: exported }
    }))

    return yield* Effect.acquireUseRelease(
      boundary,
      (value) => use(value).pipe(Effect.timeout("10 hours")),
      () => db.delete(pins).where(eq(pins.id, id)).pipe(Effect.orDie)
    )
  }
)
