/**
 * Resource grants, redemptions and share sessions.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { byteCount, epochMillis, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import { type ShareAction, ShareAudience, ShareResource } from "@envoyos/protocol/Sharing"
import type { GuestId, ShareId } from "@envoyos/sdk/Identifiers"
import { boolean, index, integer, text, uuid } from "drizzle-orm/pg-core"

/**
 * Grants with an audience, allowed actions, expiry and explicit public listing consent.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const shares = core.table("shares", {
  id: uuid().primaryKey().$type<ShareId>(),
  app: text().notNull(),
  indexPublic: boolean("index_public").default(false).notNull(),
  resourceType: text("resource_type", { enum: ShareResource.literals }).default("text").notNull(),
  maxBytes: byteCount("max_bytes").default(1073741824).notNull(),
  maxFiles: integer("max_files").default(10).notNull(),
  // Polymorphic: `resource_type` names the table, which is often an app's own. No foreign key.
  resourceId: uuid("resource_id").notNull(),
  version: text().notNull(),
  resourceName: text("resource_name"),
  installationRevision: integer("installation_revision"),
  revision: text(),
  snapshot: text(),
  live: boolean().notNull().default(false),
  audience: text({ enum: ShareAudience.literals }).notNull(),
  // Polymorphic with `audience`. Only a guest share sets it, and a disabled guest keeps its row. No foreign key.
  guestId: uuid("guest_id").$type<GuestId>(),
  actions: text().$type<typeof ShareAction.Type>().array().notNull(),
  tokenDigest: text("token_digest"),
  passphraseRequired: boolean("passphrase_required").default(false).notNull(),
  passwordHash: text("password_hash"),
  failures: integer().default(0).notNull(),
  retryAt: epochMillis("retry_at").default(0).notNull(),
  limit: integer(),
  createdAt: epochMillis("created_at"),
  uses: integer().default(0).notNull(),
  expiresAt: epochMillis("expires_at").notNull(),
  revokedAt: epochMillis("revoked_at")
}, (row) => [
  index("share_source").on(row.app, row.resourceName, row.resourceId),
  oneOf("shares_resource_type", row.resourceType, ShareResource.literals),
  oneOf("shares_audience", row.audience, ShareAudience.literals)
])

/**
 * Viewer sessions tied to a specific share for subsequent access checks. `expiresAt` slides with use. `deadline` is
 * the fixed end the session can never pass: 12 hours after redemption, or the share's own expiry when sooner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const shareSessions = core.table("share_sessions", {
  digest: text().primaryKey(),
  shareId: uuid("share_id").notNull().references(() => shares.id, { onDelete: "cascade" }).$type<ShareId>(),
  expiresAt: epochMillis("expires_at").notNull(),
  deadline: epochMillis().notNull()
}, (row) => [index("share_sessions_expiry").on(row.expiresAt), index("share_sessions_share_id").on(row.shareId)])

/**
 * Text submissions and document comments. Only the owner may read them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const shareUploads = core.table("share_uploads", {
  id: uuid().primaryKey(),
  shareId: uuid("share_id").notNull().references(() => shares.id, { onDelete: "cascade" }).$type<ShareId>(),
  revision: text(),
  content: text().notNull()
}, (row) => [index("share_uploads_reference").on(row.shareId)])
