/**
 * Durable owner inbox, channel verification and per-recipient delivery history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { epochMillis, generatedId } from "@envoyos/database/Columns"
import { invitations } from "@envoyos/identity/access/Schema"
import { vault } from "@envoyos/identity/Schema"
import type { ChannelKind, Notification, Rule } from "@envoyos/protocol/Notifications"
import type { InstallationId } from "@envoyos/sdk/Identifiers"
import { boolean, index, integer, jsonb, pgSchema, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core"

/**
 * Notification records share the application transaction.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const notifications = pgSchema("notifications")

/** @internal */
export const telegramLinks = notifications.table("telegram_links", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().unique(),
  chatId: text("chat_id").notNull().unique(),
  telegramUserId: text("telegram_user_id").notNull(),
  name: text(),
  linkedAt: epochMillis("linked_at").notNull()
})

/** @internal */
export const telegramCodes = notifications.table("telegram_codes", {
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().primaryKey(),
  hash: text().notNull().unique(),
  expires: epochMillis().notNull()
})

/**
 * One visible row per group. Every occurrence keeps its own source and delivery record.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const inbox = notifications.table(
  "inbox",
  {
    id: generatedId(),
    // No foreign key: the singleton owner row is never deleted.
    owner: uuid().notNull(),
    app: text().notNull(),
    category: text().notNull(),
    groupKey: text("group_key").notNull(),
    content: jsonb().$type<Notification>().notNull(),
    count: integer().notNull().default(1),
    updated: epochMillis().notNull(),
    read: epochMillis()
  },
  (t) => [
    uniqueIndex("inbox_group").on(t.owner, t.app, t.category, t.groupKey),
    index("inbox_page").on(t.owner, t.updated, t.id)
  ]
)

/**
 * Deduplication keys are local to a source application and owner.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const occurrences = notifications.table("occurrences", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull(),
  app: text().notNull(),
  dedupe: text().notNull(),
  item: uuid().notNull().references(() => inbox.id),
  at: epochMillis().notNull(),
  content: jsonb().$type<Notification>().notNull()
}, (t) => [uniqueIndex("notification_once").on(t.owner, t.app, t.dedupe), index("inbox_history").on(t.item, t.at)])

/**
 * Verified destinations refer to a vault record for addresses and push credentials.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const channels = notifications.table("channels", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull(),
  kind: text().$type<ChannelKind>().notNull(),
  label: text().notNull(),
  // No foreign key: a Telegram channel points at its link and every other kind at a vault record. A disabled channel
  // keeps the reference after its secret is erased.
  destination: uuid().notNull(),
  fingerprint: text().notNull(),
  origin: text(),
  device: text(),
  verified: epochMillis(),
  disabled: epochMillis(),
  created: epochMillis().notNull(),
  code: text(),
  expires: epochMillis(),
  attempts: integer().notNull().default(0)
}, (t) => [index("channel_owner").on(t.owner, t.kind), uniqueIndex("channel_address").on(t.owner, t.fingerprint)])

/**
 * A wildcard selects the owner default. App and category overrides take precedence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const preferences = notifications.table("preferences", {
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull(),
  app: text().notNull(),
  category: text().notNull(),
  rule: jsonb().$type<Rule>().notNull()
}, (t) => [primaryKey({ columns: [t.owner, t.app, t.category] })])

/**
 * Per-channel lease and final result. Provider acceptance never marks the inbox item read.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveries = notifications.table(
  "deliveries",
  {
    id: generatedId(),
    occurrence: uuid().notNull().references(() => occurrences.id, { onDelete: "cascade" }),
    channel: uuid().notNull().references(() => channels.id, { onDelete: "cascade" }),
    state: text().$type<"pending" | "sending" | "accepted" | "rejected" | "unknown" | "muted" | "failed">().default(
      "pending"
    ).notNull(),
    due: epochMillis().notNull(),
    attempts: integer().notNull().default(0),
    status: integer(),
    reason: text(),
    sentAt: epochMillis("sent_at"),
    batch: uuid().references(() => receipts.batch, { onDelete: "set null" }),
    updated: epochMillis().notNull()
  },
  (t) => [
    uniqueIndex("delivery_destination").on(t.occurrence, t.channel),
    index("notification_due").on(t.state, t.due),
    index("deliveries_channel").on(t.channel)
  ]
)

/**
 * A batch receipt stores provider status and latency without request contents.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const receipts = notifications.table("receipts", {
  batch: uuid().primaryKey(),
  channel: uuid().notNull().references(() => channels.id, { onDelete: "cascade" }),
  started: epochMillis().notNull(),
  finished: epochMillis(),
  outcome: text().notNull(),
  status: integer(),
  total: integer().notNull()
})

/**
 * The email link cannot be used as a guest invitation until the second challenge is verified.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const challenges = notifications.table("challenges", {
  invitation: uuid().primaryKey().references(() => invitations.id, { onDelete: "cascade" }),
  // Cleared before the vault record is erased, once the challenge is verified or expires.
  destination: uuid().references(() => vault.id),
  link: text().unique(),
  code: text(),
  attempts: integer().notNull().default(0),
  expires: epochMillis().notNull(),
  sent: epochMillis(),
  verified: boolean().notNull().default(false),
  delivery: text().notNull()
})

/**
 * A one-use Telegram reply belongs to one link and a specific installation revision.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const interactions = notifications.table("telegram_interactions", {
  hash: text().primaryKey(),
  link: uuid().notNull().references(() => telegramLinks.id, { onDelete: "cascade" }),
  app: uuid().notNull().references(() => installations.id, { onDelete: "cascade" }).$type<InstallationId>(),
  revision: integer().notNull(),
  command: text().notNull(),
  dedupe: text().notNull(),
  expires: epochMillis().notNull()
}, (t) => [index("telegram_interaction_expiry").on(t.expires), index("telegram_interactions_link").on(t.link)])

/**
 * A provider update and its job commit together. Keep no chat text here.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const updates = notifications.table("telegram_updates", {
  id: text().primaryKey(),
  at: epochMillis().notNull()
}, (t) => [index("telegram_update_expiry").on(t.at)])
