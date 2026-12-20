/**
 * Current installation state, resumable deployment and append-only decisions.
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { boolean, index, integer, jsonb, text, uuid } from "drizzle-orm/pg-core"
import type { Release } from "./Release.ts"

/** @internal */
export const installationStatuses = ["provisioning", "active", "disabled", "removed", "failed"] as const

/** @internal */
export const historyOutcomes = ["allow", "deny", "limit", "approval"] as const

/** @internal */
export const installations = core.table("installations", {
  id: uuid().primaryKey().$type<InstallationId>(),
  slug: text().notNull().unique(),
  origin: text().notNull().unique(),
  publisher: text().notNull(),
  digest: text().notNull(),
  release: jsonb().$type<Release>().notNull(),
  name: text(),
  lockedName: text("locked_name"),
  credential: text(),
  revision: integer().notNull(),
  status: text({ enum: installationStatuses }).notNull(),
  grants: jsonb().$type<ReadonlyArray<string>>().notNull(),
  // The host recovery agent's restore ticket. It names no row in this database, so no foreign key.
  restoring: uuid(),
  restoreReceipt: jsonb("restore_receipt"),
  restoreGeneration: integer("restore_generation").notNull().default(1),
  healthy: boolean().notNull().default(false),
  // Set by allowed access decisions and logins, at most once a minute, so reads do not write history rows.
  lastUsed: epochMillis("last_used")
}, (r) => [oneOf("installations_status", r.status, installationStatuses)])

/** @internal */
export const operations = core.table("installation_operations", {
  operation: uuid().defaultRandom().primaryKey(),
  installation: uuid().notNull().unique().references(() => installations.id, { onDelete: "cascade" }).$type<
    InstallationId
  >(),
  hash: text().notNull(),
  step: integer().notNull().default(0),
  revision: integer().notNull(),
  origin: text().notNull().unique(),
  digest: text().notNull(),
  release: jsonb().$type<Release>().notNull(),
  grants: jsonb().$type<ReadonlyArray<string>>().notNull(),
  token: text().notNull(),
  credential: text()
})

/** @internal */
export const history = core.table("installation_history", {
  id: uuid().defaultRandom().primaryKey(),
  // Retain prior permission snapshots and decisions after the operator purges an installation. No foreign key.
  installation: uuid().notNull().$type<InstallationId>(),
  at: epochMillis().notNull(),
  actor: text().notNull(),
  // An open set of labels such as `plan`, `access` or `restore.freeze`.
  action: text().notNull(),
  target: text().notNull(),
  reason: text().notNull(),
  outcome: text({ enum: historyOutcomes }).notNull(),
  requestId: text("request_id").notNull(),
  previousRevision: integer("previous_revision").notNull(),
  revision: integer().notNull(),
  digest: text().notNull(),
  grants: jsonb().$type<ReadonlyArray<string>>().notNull()
}, (r) => [
  index("installation_history_lookup").on(r.installation, r.at),
  index("installation_history_at").on(r.at),
  oneOf("installation_history_outcome", r.outcome, historyOutcomes)
])
