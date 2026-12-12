import { MemoryEventData, MemoryEventKind } from "@envoyos/tide-domain/memory/Events"
import {
  BriefField,
  Evidence,
  MemoryData,
  MemoryKind,
  MemoryScope,
  MemorySource,
  MemoryStatus,
  PersonField,
  RetireProposal
} from "@envoyos/tide-domain/memory/Memory"
import { Origin } from "@envoyos/tide-domain/Origin"
import { sql } from "drizzle-orm"
import { foreignKey, index, integer, primaryKey, real, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { userId } from "../users/tables.ts"

// No foreign keys on `x_user_id` and `post_id`: memory about a person or a post must not wait for their profile or
// the post to be parsed (an import runs before a reparse finishes).
/**
 * What tide knows about the user, their accounts, people and posts, as it stands; its history is `memory_events`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const memory = tideSchema.table("memory", {
  userId: userId(),
  id: typeId("memory")("id").notNull(),
  scope: text("scope", { enum: MemoryScope.literals }).notNull(),
  accountId: typeId("account")("account_id"),
  xUserId: text("x_user_id"),
  postId: text("post_id"),
  kind: text("kind", { enum: MemoryKind.literals }).notNull(),
  field: text("field", { enum: [...BriefField.literals, ...PersonField.literals] }),
  text: text("text").notNull(),
  data: jsonbSchema(Schema.NullOr(MemoryData))("data"),
  status: text("status", { enum: MemoryStatus.literals }).notNull(),
  source: text("source", { enum: MemorySource.literals }).notNull(),
  evidence: jsonbSchema(Schema.Array(Evidence))("evidence").notNull(),
  confidence: real("confidence"),
  seenCount: integer("seen_count").notNull().default(1),
  author: jsonbSchema(Origin)("author").notNull(),
  supersedes: typeId("memory")("supersedes"),
  retireProposal: jsonbSchema(Schema.NullOr(RetireProposal))("retire_proposal"),
  expiresAt: dateTimeUtc("expires_at"),
  createdAt: dateTimeUtc("created_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull(),
  decidedAt: dateTimeUtc("decided_at")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("memory_user_scope_account_status_idx").on(table.userId, table.scope, table.accountId, table.status),
  index("memory_user_person_idx").on(table.userId, table.xUserId).where(sql`${table.scope} = 'person'`),
  index("memory_user_post_idx").on(table.userId, table.postId).where(sql`${table.scope} = 'post'`),
  // One active entry per brief field and account: making a new one active retires the old one in the same
  // transaction.
  uniqueIndex("memory_user_brief_active_idx").on(table.userId, table.accountId, table.field)
    .where(sql`${table.kind} = 'brief' and ${table.status} = 'active'`),
  // The expiry sweep reads across users: temporary facts by `expires_at`, untouched proposals by `updated_at`.
  index("memory_expires_idx").on(table.expiresAt),
  index("memory_status_updated_idx").on(table.status, table.updatedAt),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  // No `onDelete`: entries are only ever deleted with their user, whose cascade removes them all at once.
  foreignKey({ columns: [table.userId, table.supersedes], foreignColumns: [table.userId, table.id] })
])

/**
 * Every change in a memory entry's life, appended and never changed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const memoryEvents = tideSchema.table("memory_events", {
  userId: userId(),
  id: typeId("mevent")("id").notNull(),
  memoryId: typeId("memory")("memory_id").notNull(),
  at: dateTimeUtc("at").notNull(),
  by: jsonbSchema(Origin)("by").notNull(),
  // `data.kind` again, so "what changed since" filters without reading jsonb.
  kind: text("kind", { enum: MemoryEventKind.literals }).notNull(),
  data: jsonbSchema(MemoryEventData)("data").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("memory_events_user_memory_idx").on(table.userId, table.memoryId, table.at),
  index("memory_events_user_at_idx").on(table.userId, table.at),
  foreignKey({ columns: [table.userId, table.memoryId], foreignColumns: [memory.userId, memory.id] })
    .onDelete("cascade")
])
