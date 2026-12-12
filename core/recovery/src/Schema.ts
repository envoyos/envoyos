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

const millis = (name: string) => bigint(name, { mode: "number" })

/**
 * A failed or interrupted checkpoint never replaces the last verified one.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const points = recovery.table("points", {
  id: uuid().primaryKey(),
  started: millis("started").notNull(),
  state: text().$type<"Pending" | "Verified" | "Unusable">().notNull(),
  target: millis("target"),
  verified: millis("verified"),
  backup: text(),
  count: integer(),
  bytes: millis("bytes"),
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
  at: millis("at").notNull(),
  healthy: boolean().notNull(),
  archived: millis("archived"),
  oldest: millis("oldest"),
  pending: integer(),
  free: millis("free"),
  failures: integer(),
  duration: millis("duration"),
  databaseLoss: millis("database_loss"),
  objectLoss: millis("object_loss"),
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
  changed: millis("changed").notNull()
})
