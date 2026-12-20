/**
 * Durable operational evidence. The independent signed manifest survives loss of this database.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { byteCount, durationMillis, epochMillis } from "@envoyos/database/Columns"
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
 * A failed or interrupted checkpoint never replaces the last verified one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const points = recovery.table("points", {
  id: uuid().primaryKey(),
  started: epochMillis().notNull(),
  state: text().$type<"Pending" | "Verified" | "Unusable">().notNull(),
  target: epochMillis(),
  verified: epochMillis(),
  backup: text(),
  count: integer(),
  bytes: byteCount(),
  digest: text()
}, (row) => [index("recovery_latest").on(row.state, row.started)])

/**
 * Latest archive observation and last independent drill. Missing evidence stays unknown.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const checks = recovery.table("checks", {
  kind: text().primaryKey(),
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
})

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
  phase: text().$type<"sealed" | "quarantined" | "restored" | "released">().notNull(),
  changed: epochMillis().notNull()
})
