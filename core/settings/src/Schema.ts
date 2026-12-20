/**
 * Scoped overrides and monotonic revisions retained across resets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { core } from "@envoyos/database/schema/Core"
import { bigint, integer, jsonb, primaryKey, text, uuid } from "drizzle-orm/pg-core"

const identity = () => ({
  // The singleton owner row is never deleted, so no foreign key.
  owner: uuid().notNull(),
  key: text().notNull()
})

// Keep the revision after the last reset so an old tab cannot reuse revision zero.
/**
 * Owner and key revisions shared across override scopes, including after a reset.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const revisions = core.table("setting_revisions", {
  ...identity(),
  revision: bigint({ mode: "number" }).notNull()
}, (row) => [primaryKey({ columns: [row.owner, row.key] })])

/**
 * Versioned values keyed by owner, preference, scope and target.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const overrides = core.table("setting_overrides", {
  ...identity(),
  scope: text({ enum: ["owner", "application", "device"] }).notNull(),
  target: text().notNull(),
  version: integer().notNull(),
  revision: bigint({ mode: "number" }).notNull(),
  value: jsonb().notNull()
}, (row) => [primaryKey({ columns: [row.owner, row.key, row.scope, row.target] })])
