/**
 * Durable owner inbox, channel verification and per-recipient delivery history.
 *
 * @stability unstable
 * @since 0.0.1
 */
import type { ChannelKind, Notification, Rule } from "@envoyos/protocol/Notifications"
import {
  bigint,
  boolean,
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

const time = (name: string) => bigint(name, { mode: "number" })

const id = () => uuid().primaryKey().defaultRandom()

/** @internal */
export const telegramLinks = notifications.table("telegram_links", {
  id: id(),
  owner: uuid().notNull().unique(),
  chatId: text("chat_id").notNull().unique(),
  telegramUserId: text("telegram_user_id").notNull(),
  name: text(),
  linkedAt: time("linked_at").notNull()
})

/** @internal */
export const telegramCodes = notifications.table("telegram_codes", {
  owner: uuid().primaryKey(),
  hash: text().notNull().unique(),
  expires: time("expires").notNull()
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
    id: id(),
    owner: uuid().notNull(),
    app: text().notNull(),
    category: text().notNull(),
    groupKey: text("group_key").notNull(),
    content: jsonb().$type<Notification>().notNull(),
    count: integer().notNull().default(1),
    updated: time("updated").notNull(),
    read: time("read")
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
  id: id(),
  owner: uuid().notNull(),
  app: text().notNull(),
  dedupe: text().notNull(),
  item: uuid().notNull().references(() => inbox.id),
  at: time("at").notNull(),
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
  id: id(),
  owner: uuid().notNull(),
  kind: text().$type<ChannelKind>().notNull(),
  label: text().notNull(),
  destination: uuid().notNull(),
  fingerprint: text().notNull(),
  origin: text(),
  device: text(),
  verified: time("verified"),
  disabled: time("disabled"),
  created: time("created").notNull(),
  code: text(),
  expires: time("expires"),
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
    id: id(),
    occurrence: uuid().notNull().references(() => occurrences.id),
    channel: uuid().notNull().references(() => channels.id),
    state: text().$type<"pending" | "sending" | "accepted" | "rejected" | "unknown" | "muted" | "failed">().default(
      "pending"
    ).notNull(),
    due: time("due").notNull(),
    attempts: integer().notNull().default(0),
    status: integer(),
    batch: uuid(),
    updated: time("updated").notNull()
  },
  (t) => [uniqueIndex("delivery_destination").on(t.occurrence, t.channel), index("notification_due").on(t.state, t.due)]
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
  channel: uuid().notNull(),
  started: time("started").notNull(),
  finished: time("finished"),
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
  invitation: uuid().primaryKey(),
  destination: uuid().notNull(),
  link: text().unique(),
  code: text(),
  attempts: integer().notNull().default(0),
  expires: time("expires").notNull(),
  sent: time("sent"),
  verified: boolean().notNull().default(false),
  delivery: text().notNull()
})
