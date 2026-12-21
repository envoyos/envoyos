/**
 * Durable operational evidence. The independent signed manifest survives loss of this database.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { pgSchema, text, uuid } from "drizzle-orm/pg-core"

/**
 * Only the backup operator can change evidence.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const recovery = pgSchema("recovery")

/**
 * Isolation of a restored instance, from `sealed` to `released`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const isolationPhases = ["sealed", "quarantined", "restored", "released"] as const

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
