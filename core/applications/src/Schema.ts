/**
 * Current installation state, resumable deployment and append-only decisions.
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { Link } from "@envoyos/protocol/Agent"
import type { InstallationId, ObjectId, OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import type { Described } from "@envoyos/sdk/Intents"
import { sql } from "drizzle-orm"
import { boolean, index, integer, jsonb, text, unique, uuid } from "drizzle-orm/pg-core"

import type { Release } from "./Release.ts"

/**
 * Lifecycle states an installation row may hold.
 * @internal
 */
export const installationStatuses = ["provisioning", "active", "disabled", "removed", "failed"] as const

/**
 * Decision outcomes the installation history records.
 * @internal
 */
export const historyOutcomes = ["allow", "deny", "limit", "approval"] as const

/**
 * Current state of each installed application: its release, grants, credential and restore marker.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const installations = core.table("installations", {
  id: uuid().primaryKey().$type<InstallationId>(),
  slug: text().notNull().unique(),
  origin: text().notNull().unique(),
  publisher: text().notNull(),
  digest: text().notNull(),
  release: jsonb().$type<Release>().notNull(),
  name: text(),
  lockedName: text("locked_name"),
  // The SHA-256 of the app credential, which authenticates the app to Core.
  credential: text(),
  // The key Core signs its proofs to the app with, sealed under the vault (`Credentials.sealValue`). Derived from the
  // credential at enrollment, so the digest above cannot sign.
  proofKey: text("proof_key"),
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

/**
 * The one resumable install or update operation per installation, with the step it reached.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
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
  // The reviewed links and the pending requests to this app the owner confirmed. Both apply at activation.
  links: jsonb().$type<ReadonlyArray<Link>>().notNull().default([]),
  confirmations: jsonb().$type<ReadonlyArray<string>>().notNull().default([]),
  token: text().notNull(),
  credential: text(),
  proofKey: text("proof_key")
})

/**
 * Append-only permission snapshots and access decisions, kept after an installation is purged.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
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

/**
 * What a link grants: an operation version, an event version, a searchable resource kind, reference resolution, or
 * files the provider hands to the caller.
 * @internal
 */
export const linkKinds = ["operation", "events", "search", "references", "files"] as const

/**
 * How a granted link runs: a write operation at once or after the owner approves each call, and an event
 * subscription delivering or paused. A paused subscription receives no deliveries, but its app can still catch up
 * with `events.read`.
 * @internal
 */
export const linkModes = ["allow", "ask", "paused"] as const

/**
 * A link waits for its provider, is in force, or was revoked.
 * @internal
 */
export const linkStates = ["pending", "granted", "revoked"] as const

/**
 * The owner's grants from one installed caller to one provider, keyed by the provider's manifest id. `publisher` and
 * `contract` are pinned when the link is granted, so a provider from another publisher or with another contract for
 * the same operation version matches no grant. `revision` grows on every change, so a check taken earlier fails.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const appLinks = core.table("app_links", {
  id: generatedId(),
  caller: uuid().notNull().references(() => installations.id, { onDelete: "cascade" }).$type<InstallationId>(),
  // A manifest id, not an installation: the provider may not be installed yet.
  provider: text().notNull(),
  publisher: text(),
  kind: text({ enum: linkKinds }).notNull(),
  name: text().notNull(),
  version: integer().notNull(),
  contract: text(),
  mode: text({ enum: linkModes }).notNull().default("allow"),
  state: text({ enum: linkStates }).notNull(),
  revision: integer().notNull().default(1),
  grantedAt: epochMillis("granted_at"),
  revokedAt: epochMillis("revoked_at")
}, (r) => [
  unique("app_links_use").on(r.caller, r.provider, r.kind, r.name, r.version),
  index("app_links_granted").on(r.provider, r.kind, r.name, r.version).where(sql`${r.state} = 'granted'`),
  oneOf("app_links_kind", r.kind, linkKinds),
  oneOf("app_links_mode", r.mode, linkModes),
  oneOf("app_links_state", r.state, linkStates)
])

/**
 * What an intent asks for, as `Intents.Action`.
 * @internal
 */
export const intentActions = ["open", "edit", "share", "capture"] as const

/**
 * An intent is waiting for the owner's pick, or went to one handler.
 * @internal
 */
export const intentStates = ["open", "dispatched"] as const

/**
 * An intent's subject as stored: the described parts, and the source's file id beside its description.
 * @internal
 */
export type StoredSubject = Omit<Described, "file"> & {
  readonly file?: NonNullable<Described["file"]> & { readonly id: ObjectId }
}

/**
 * Items an installed app asked Home to open or send elsewhere. `source` is null for text the owner captured in Home
 * itself, which Home sends to the handler at once. Only the owner picks a handler, once, before `expires_at`. The pick records the handler installation, its handler id and, for share and capture, the run that
 * consumes the intent, which `permitted` checks on every lease step.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const intents = core.table("intents", {
  id: generatedId(),
  source: uuid().references(() => installations.id, { onDelete: "cascade" }).$type<InstallationId>(),
  owner: uuid().notNull().$type<OwnerId>(),
  action: text({ enum: intentActions }).notNull(),
  subject: jsonb().$type<StoredSubject>().notNull(),
  state: text({ enum: intentStates }).notNull().default("open"),
  handler: uuid().references(() => installations.id, { onDelete: "set null" }).$type<InstallationId>(),
  handlerId: text("handler_id"),
  run: uuid().$type<RunId>(),
  createdAt: epochMillis("created_at").notNull(),
  expiresAt: epochMillis("expires_at").notNull()
}, (r) => [
  // Serves `core.intents`, the retention target that deletes expired intents.
  index("intent_expiry").on(r.expiresAt),
  index("intent_source").on(r.source),
  index("intent_handler").on(r.handler),
  oneOf("intent_action", r.action, intentActions),
  oneOf("intent_state", r.state, intentStates)
])
