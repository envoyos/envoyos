/**
 * Scoped overrides and monotonic revisions retained across resets.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { PrincipalId } from "@envoyos/sdk/Identifiers"
import { bigint, integer, jsonb, primaryKey, text, uuid } from "drizzle-orm/pg-core"

import { scopes } from "./Definitions.ts"

const identity = () => ({
  // The owner or a guest, whose own preferences such as the home layout live here. Neither row is ever deleted, so
  // no foreign key.
  owner: uuid().notNull().$type<PrincipalId>(),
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
  scope: text({ enum: scopes.literals }).notNull(),
  target: text().notNull(),
  version: integer().notNull(),
  revision: bigint({ mode: "number" }).notNull(),
  value: jsonb().notNull()
}, (row) => [
  primaryKey({ columns: [row.owner, row.key, row.scope, row.target] }),
  oneOf("setting_overrides_scope", row.scope, scopes.literals)
])
