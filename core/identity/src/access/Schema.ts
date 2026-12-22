/**
 * Delegated device access, guests and their invitations.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { epochMillis, oneOf } from "@envoyos/database/Columns"
import { core } from "@envoyos/database/schema/Core"
import type { DeviceId, GuestId, OwnerId } from "@envoyos/sdk/Identifiers"
import { boolean, index, integer, text, uuid } from "drizzle-orm/pg-core"

/**
 * Kinds of delegated client. The pairing request schema in `@envoyos/protocol/IdentityDevices` accepts the same set.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const deviceKinds = ["terminal", "device", "service", "agent", "worker", "app"] as const

/**
 * Roles an invitation grants. A `reader` only reads, and a `tester` gets an isolated workspace.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const invitationRoles = ["reader", "contributor", "tester"] as const

/**
 * Pairing requests and device grants scoped by app, action and optional resource. An `app` device belongs to one
 * installation and holds that app's declared `scopes` instead of actions, so no other device check accepts it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const devices = core.table("devices", {
  id: uuid().primaryKey().$type<DeviceId>(),
  kind: text({ enum: deviceKinds }).notNull(),
  label: text().notNull(),
  app: text().notNull(),
  actions: text().array().notNull(),
  // An app record ID. Apps keep their records in their own databases, so no foreign key.
  resource: uuid(),
  // Foreign key in hand-written SQL, as for `workspace_grants`: purging the installation deletes its devices.
  installation: uuid(),
  scopes: text().array().notNull().default([]),
  codeDigest: text("code_digest").unique(),
  pollDigest: text("poll_digest").unique(),
  polls: integer().default(0).notNull(),
  nextPoll: epochMillis("next_poll").notNull(),
  pairUntil: epochMillis("pair_until").notNull(),
  // Set on approval. The singleton owner row is never deleted, so no foreign key.
  owner: uuid().$type<OwnerId>(),
  tokenDigest: text("token_digest").unique(),
  expires: epochMillis(),
  lastUse: epochMillis("last_use"),
  revoked: boolean().default(false).notNull()
}, (row) => [
  index("devices_pair_until").on(row.pairUntil),
  index("devices_installation").on(row.installation),
  oneOf("devices_kind", row.kind, deviceKinds)
])

/**
 * Guest identities that the owner can disable across invitations.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const guests = core.table("guests", {
  id: uuid().primaryKey().$type<GuestId>(),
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
  // The singleton owner row is never deleted, so no foreign key.
  owner: uuid().notNull().$type<OwnerId>(),
  label: text().notNull(),
  app: text().notNull(),
  role: text({ enum: invitationRoles }).notNull(),
  workspace: text().notNull(),
  actions: text().array().notNull().default([]),
  revision: integer().notNull().default(1),
  digest: text().unique(),
  guestId: uuid("guest_id").$type<GuestId>().references(() => guests.id),
  createdAt: epochMillis("created_at"),
  redeemUntil: epochMillis("redeem_until").notNull(),
  expires: epochMillis().notNull(),
  confirmed: boolean().default(false).notNull(),
  revoked: boolean().default(false).notNull()
}, (row) => [
  index("invitations_recipient").on(row.guestId, row.app),
  oneOf("invitations_role", row.role, invitationRoles)
])

/**
 * Only owner-confirmed installed workspaces have authority. Keep the invitation ID for audit.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const workspaceGrants = core.table("workspace_grants", {
  id: uuid().primaryKey().references(() => invitations.id),
  // The inviting owner. The singleton owner row is never deleted, so no foreign key.
  issuer: uuid().notNull().$type<OwnerId>(),
  guest: uuid().notNull().$type<GuestId>().references(() => guests.id),
  // Foreign key in hand-written SQL: @envoyos/applications depends on this package, so this schema cannot import
  // `installations`. Purging an installation cascades to its grants.
  installation: uuid().notNull(),
  workspace: text().notNull(),
  actions: text().array().notNull(),
  tester: boolean().notNull(),
  expires: epochMillis().notNull(),
  revision: integer().notNull(),
  revoked: boolean().notNull().default(false)
}, (row) => [
  index("workspace_recipient").on(row.guest, row.installation, row.expires),
  index("workspace_grants_installation").on(row.installation)
])
