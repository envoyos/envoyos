/**
 * Delegated device access and isolated guest data.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { core } from "@envoyos/database/schema/Idempotency"
import { bigint, boolean, index, integer, text, uuid } from "drizzle-orm/pg-core"

/**
 * Pairing requests and device grants scoped by app, action and optional resource.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const devices = core.table("devices", {
  id: uuid().primaryKey(),
  kind: text().notNull(),
  label: text().notNull(),
  app: text().notNull(),
  actions: text().array().notNull(),
  resource: uuid(),
  codeDigest: text("code_digest").unique(),
  pollDigest: text("poll_digest").unique(),
  polls: integer().default(0).notNull(),
  nextPoll: bigint("next_poll", { mode: "number" }).notNull(),
  pairUntil: bigint("pair_until", { mode: "number" }).notNull(),
  owner: text(),
  tokenDigest: text("token_digest").unique(),
  expires: bigint({ mode: "number" }),
  lastUse: bigint("last_use", { mode: "number" }),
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
  digest: text().unique(),
  guestId: text("guest_id").references(() => guests.id),
  redeemUntil: bigint("redeem_until", { mode: "number" }).notNull(),
  expires: bigint({ mode: "number" }).notNull(),
  confirmed: boolean().default(false).notNull(),
  revoked: boolean().default(false).notNull()
}, (row) => [index("invitations_recipient").on(row.guestId, row.app)])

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
