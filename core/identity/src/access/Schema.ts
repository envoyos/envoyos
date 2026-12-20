/**
 * Delegated device access and isolated guest data.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { DeviceId } from "@envoyos/sdk/Identifiers"
import { boolean, index, integer, text, uuid } from "drizzle-orm/pg-core"

/**
 * Pairing requests and device grants scoped by app, action and optional resource.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const devices = core.table("devices", {
  id: uuid().primaryKey().$type<DeviceId>(),
  kind: text().notNull(),
  label: text().notNull(),
  app: text().notNull(),
  actions: text().array().notNull(),
  resource: uuid(),
  codeDigest: text("code_digest").unique(),
  pollDigest: text("poll_digest").unique(),
  polls: integer().default(0).notNull(),
  nextPoll: epochMillis("next_poll").notNull(),
  pairUntil: epochMillis("pair_until").notNull(),
  owner: text(),
  tokenDigest: text("token_digest").unique(),
  expires: epochMillis(),
  lastUse: epochMillis("last_use"),
  revoked: boolean().default(false).notNull()
}, (row) => [index("devices_pair_until").on(row.pairUntil)])

/**
 * Guest identities that the owner can disable across invitations.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const guests = core.table("guests", {
  id: text().primaryKey(),
  disabled: boolean().default(false).notNull()
})

/**
 * Time-limited app grants with separate claim and owner confirmation steps.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const invitations = core.table("invitations", {
  id: uuid().primaryKey(),
  owner: text().notNull(),
  label: text().notNull(),
  app: text().notNull(),
  role: text().notNull(),
  workspace: text().notNull().default("demo"),
  actions: text().array().notNull().default([]),
  revision: integer().notNull().default(1),
  digest: text().unique(),
  guestId: text("guest_id").references(() => guests.id),
  createdAt: epochMillis("created_at"),
  redeemUntil: epochMillis("redeem_until").notNull(),
  expires: epochMillis().notNull(),
  confirmed: boolean().default(false).notNull(),
  revoked: boolean().default(false).notNull()
}, (row) => [index("invitations_recipient").on(row.guestId, row.app)])

/**
 * Only owner-confirmed installed workspaces have authority. Keep the invitation ID for audit.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workspaceGrants = core.table("workspace_grants", {
  id: uuid().primaryKey().references(() => invitations.id),
  issuer: text().notNull(),
  guest: text().notNull().references(() => guests.id),
  installation: uuid().notNull(),
  workspace: text().notNull(),
  actions: text().array().notNull(),
  tester: boolean().notNull(),
  expires: epochMillis().notNull(),
  revision: integer().notNull(),
  revoked: boolean().notNull().default(false)
}, (row) => [index("workspace_recipient").on(row.guest, row.installation, row.expires)])

/**
 * Guest records attached to a single invitation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const demoItems = core.table("demo_items", {
  id: uuid().primaryKey(),
  grant: uuid().notNull().references(() => invitations.id),
  message: text().notNull()
}, (row) => [index("demo_grant").on(row.grant)])
