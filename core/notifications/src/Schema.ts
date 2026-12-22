/**
 * Durable owner inbox, channel verification and per-recipient delivery history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import { epochMillis, generatedId, oneOf } from "@envoyos/database/Columns"
import { invitations } from "@envoyos/identity/access/Schema"
import { vault } from "@envoyos/identity/Schema"
import { channelKind, type Notification, type Rule } from "@envoyos/protocol/Notifications"
import type { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core"

/**
 * Notification records share the application transaction.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const notifications = pgSchema("notifications")

/**
 * The owner's link to one private Telegram chat. At most one per owner and one per chat.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const telegramLinks = notifications.table("telegram_links", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().unique().$type<OwnerId>(),
  chatId: text("chat_id").notNull().unique(),
  telegramUserId: text("telegram_user_id").notNull(),
  name: text(),
  linkedAt: epochMillis("linked_at").notNull()
})

/**
 * The owner's pending link code, stored as a hash with its expiry.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const telegramCodes = notifications.table("telegram_codes", {
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().primaryKey().$type<OwnerId>(),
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
    owner: uuid().notNull().$type<OwnerId>(),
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
  owner: uuid().notNull().$type<OwnerId>(),
  app: text().notNull(),
  dedupe: text().notNull(),
  item: uuid().notNull().references(() => inbox.id),
  at: epochMillis().notNull(),
  content: jsonb().$type<Notification>().notNull()
}, (t) => [
  uniqueIndex("notification_once").on(t.owner, t.app, t.dedupe),
  index("inbox_history").on(t.item, t.at),
  index("occurrences_at").on(t.at)
])

/**
 * Verified destinations refer to a vault record for addresses and push credentials, or to a Telegram link. An active
 * channel holds exactly the target its kind needs. Disabling erases the target and keeps the channel for its history.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const channels = notifications.table("channels", {
  id: generatedId(),
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  kind: text({ enum: channelKind.literals }).notNull(),
  label: text().notNull(),
  credential: uuid().references(() => vault.id, { onDelete: "set null" }),
  link: uuid().references(() => telegramLinks.id, { onDelete: "set null" }),
  fingerprint: text().notNull(),
  origin: text(),
  device: text(),
  verified: epochMillis(),
  disabled: epochMillis(),
  created: epochMillis().notNull(),
  code: text(),
  expires: epochMillis(),
  attempts: integer().notNull().default(0)
}, (t) => [
  index("channel_owner").on(t.owner, t.kind),
  uniqueIndex("channel_address").on(t.owner, t.fingerprint),
  index("channels_credential").on(t.credential),
  index("channels_link").on(t.link),
  oneOf("channels_kind", t.kind, channelKind.literals),
  check(
    "channels_target",
    sql`case when ${t.kind} = 'telegram'
      then ${t.credential} is null and (${t.link} is not null or ${t.disabled} is not null)
      else ${t.link} is null and (${t.credential} is not null or ${t.disabled} is not null) end`
  )
])

/**
 * A wildcard selects the owner default. App and category overrides take precedence.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const preferences = notifications.table("preferences", {
  // No foreign key: the singleton owner row is never deleted.
  owner: uuid().notNull().$type<OwnerId>(),
  app: text().notNull(),
  category: text().notNull(),
  rule: jsonb().$type<Rule>().notNull()
}, (t) => [primaryKey({ columns: [t.owner, t.app, t.category] })])

/**
 * Every state of a per-channel delivery. `muted` marks a delivery held back by the daily limit.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deliveryStates = ["pending", "sending", "accepted", "rejected", "unknown", "muted", "failed"] as const

/**
 * What a channel provider reported for one send. `pending` asks for a later retry.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const transportOutcomes = ["accepted", "rejected", "unknown", "pending", "failed"] as const

/**
 * A batch outcome: `sending` until the provider answers, then its transport outcome.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const batchOutcomes = ["sending", ...transportOutcomes] as const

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
    state: text({ enum: deliveryStates }).default("pending").notNull(),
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
    index("deliveries_channel").on(t.channel),
    index("deliveries_batch").on(t.batch),
    oneOf("deliveries_state", t.state, deliveryStates)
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
  outcome: text({ enum: batchOutcomes }).notNull(),
  status: integer(),
  total: integer().notNull()
}, (t) => [
  index("receipts_finished").on(t.finished),
  index("receipts_channel").on(t.channel),
  oneOf("receipts_outcome", t.outcome, batchOutcomes)
])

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
  delivery: text({ enum: transportOutcomes }).notNull()
}, (t) => [oneOf("challenges_delivery", t.delivery, transportOutcomes)])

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
}, (t) => [
  index("telegram_interaction_expiry").on(t.expires),
  index("telegram_interactions_link").on(t.link),
  index("telegram_interactions_app").on(t.app)
])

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
