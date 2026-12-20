/**
 * Durable operational evidence. The independent signed manifest survives loss of this database.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { byteCount, durationMillis, epochMillis, oneOf } from "@envoyos/database/Columns"
import { boolean, index, integer, pgSchema, text, uuid } from "drizzle-orm/pg-core"

/**
 * Only the backup operator can change evidence.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const recovery = pgSchema("recovery")

/**
 * Checkpoint states. Only a `Verified` point can be restored.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const pointStates = ["Pending", "Verified", "Unusable"] as const

/**
 * Recorded health checks. `last-success` keeps the latest healthy drill beside the latest attempt.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const checkKinds = ["archive", "drill", "last-success"] as const

/**
 * Isolation of a restored instance, from `sealed` to `released`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const isolationPhases = ["sealed", "quarantined", "restored", "released"] as const

/**
 * A failed or interrupted checkpoint never replaces the last verified one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const points = recovery.table("points", {
  id: uuid().primaryKey(),
  started: epochMillis().notNull(),
  state: text({ enum: pointStates }).notNull(),
  target: epochMillis(),
  verified: epochMillis(),
  backup: text(),
  count: integer(),
  bytes: byteCount(),
  digest: text()
}, (row) => [index("recovery_latest").on(row.state, row.started), oneOf("points_state", row.state, pointStates)])

/**
 * Latest archive observation and last independent drill. Missing evidence stays unknown.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const checks = recovery.table("checks", {
  kind: text({ enum: checkKinds }).primaryKey(),
  at: epochMillis().notNull(),
  healthy: boolean().notNull(),
  archived: epochMillis(),
  oldest: epochMillis(),
  pending: integer(),
  free: byteCount(),
  failures: integer(),
  duration: durationMillis(),
  databaseLoss: durationMillis("database_loss"),
  objectLoss: durationMillis("object_loss"),
  // One row per kind, so the foreign key needs no index.
  point: uuid().references(() => points.id, { onDelete: "set null" })
}, (row) => [oneOf("checks_kind", row.kind, checkKinds)])

/**
 * A restored instance stays sealed until owner re-enrollment and explicit review.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const isolation = recovery.table("isolation", {
  id: text().primaryKey(),
  // A recovery point, or on a managed replacement host the first 128 bits of the host snapshot digest, which has no
  // row here. No foreign key.
  point: uuid().notNull(),
  phase: text({ enum: isolationPhases }).notNull(),
  changed: epochMillis().notNull()
}, (row) => [oneOf("isolation_phase", row.phase, isolationPhases)])

/**
 * Objects copied into the isolated recovery location. The archive is write-once and content-addressed, so a recorded
 * key is not read again on the next capture. The sampled check refreshes `verified_at`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const archived = recovery.table("archived", {
  key: text().primaryKey(),
  sha256: text().notNull(),
  bytes: byteCount().notNull(),
  copiedAt: epochMillis("copied_at").notNull(),
  verifiedAt: epochMillis("verified_at").notNull()
}, (row) => [index("archived_verified").on(row.verifiedAt)])

/**
 * Product bytes hashed at a given ETag and size, so an unchanged product is not hashed again.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const productDigests = recovery.table("product_digests", {
  key: text().primaryKey(),
  etag: text().notNull(),
  bytes: byteCount().notNull(),
  sha256: text().notNull()
})
