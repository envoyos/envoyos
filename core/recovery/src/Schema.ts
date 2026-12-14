/**
 * Durable operational evidence. The independent signed manifest survives loss of this database.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { bigint, boolean, index, integer, pgSchema, text, uuid } from "drizzle-orm/pg-core"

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
  started: bigint("started", { mode: "number" }).notNull(),
  state: text().$type<"Pending" | "Verified" | "Unusable">().notNull(),
  target: bigint("target", { mode: "number" }),
  verified: bigint("verified", { mode: "number" }),
  backup: text(),
  count: integer(),
  bytes: bigint("bytes", { mode: "number" }),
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
  at: bigint("at", { mode: "number" }).notNull(),
  healthy: boolean().notNull(),
  archived: bigint("archived", { mode: "number" }),
  oldest: bigint("oldest", { mode: "number" }),
  pending: integer(),
  free: bigint("free", { mode: "number" }),
  failures: integer(),
  duration: bigint("duration", { mode: "number" }),
  databaseLoss: bigint("database_loss", { mode: "number" }),
  objectLoss: bigint("object_loss", { mode: "number" }),
  point: uuid()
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
  point: uuid().notNull(),
  phase: text().$type<"sealed" | "quarantined" | "restored" | "released">().notNull(),
  changed: bigint("changed", { mode: "number" }).notNull()
})
