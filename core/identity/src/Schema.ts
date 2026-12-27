/**
 * Session families, authorization flows, audit records and encrypted credentials.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import { AccountKind } from "@envoyos/protocol/Identity"
import type { OwnerId } from "@envoyos/sdk/Identifiers"
import { boolean, index, text, uuid } from "drizzle-orm/pg-core"

import { workspaceGrants } from "./access/Schema.ts"

/**
 * Parent sessions whose removal also revokes their application sessions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const families = core.table("session_families", {
  id: generatedId(),
  digest: text().unique().notNull(),
  // The owner or a guest. They live in different tables, so no foreign key.
  subject: uuid().notNull(),
  kind: text({ enum: AccountKind.literals }).notNull(),
  // The browser and device the session was last used from, such as "Chrome on Mac".
  browser: text(),
  verified: epochMillis().notNull(),
  used: epochMillis("used_at"),
  expires: epochMillis("expires_at").notNull()
}, (t) => [
  // Every sign-in deletes the expired families, and a guest's revocation deletes the guest's.
  index("session_families_expiry").on(t.expires),
  index("session_families_subject").on(t.kind, t.subject),
  oneOf("session_families_kind", t.kind, AccountKind.literals)
])

/**
 * Token digests bound to a host, application and session family.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const sessions = core.table("app_sessions", {
  digest: text().primaryKey(),
  family: uuid().notNull().references(() => families.id, { onDelete: "cascade" }),
  host: text().notNull(),
  workspaceGrant: uuid("workspace_grant").references(() => workspaceGrants.id, { onDelete: "cascade" }),
  app: text().notNull()
}, (t) => [index("session_family").on(t.family), index("app_sessions_workspace_grant").on(t.workspaceGrant)])

/**
 * Short-lived authorization requests and single-use codes bound to a callback.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const flows = core.table("authorization_codes", {
  state: text().primaryKey(),
  app: text().notNull(),
  seed: text().notNull(),
  callback: text().notNull(),
  challenge: text().notNull(),
  code: text(),
  family: uuid().references(() => families.id, { onDelete: "cascade" }),
  expires: epochMillis("expires_at").notNull()
}, (t) => [index("authorization_codes_family").on(t.family)])

/**
 * Access decisions correlated with a request trace.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const events = core.table("identity_audit", {
  id: generatedId(),
  actor: text().notNull(),
  // An open set of labels such as `credential.store` or `restore.freeze`.
  action: text().notNull(),
  target: text().notNull(),
  // Open: a policy decision, or the state an operation settled in, such as an AI request's.
  decision: text().notNull(),
  at: epochMillis().notNull(),
  trace: text().notNull()
}, (t) => [index("credential_activity").on(t.target, t.action, t.at), index("identity_audit_page").on(t.at, t.id)])

/**
 * Encrypted credentials with owner, service, purpose and key version.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const vault = core.table("credentials", {
  id: uuid().primaryKey(),
  // The singleton owner row is never deleted, so no foreign key.
  owner: uuid().notNull().$type<OwnerId>(),
  // Open: a `VaultService`, or an installed app's ID for its own key.
  service: text().notNull(),
  purpose: text().notNull(),
  version: text().notNull(),
  createdAt: epochMillis("created_at"),
  rotatedAt: epochMillis("rotated_at"),
  suspended: boolean().default(false).notNull(),
  ciphertext: text().notNull()
})
