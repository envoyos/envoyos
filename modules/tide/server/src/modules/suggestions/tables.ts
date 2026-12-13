import { Match } from "@envoyos/tide-domain/matching/Match"
import { Origin } from "@envoyos/tide-domain/Origin"
import { Draft } from "@envoyos/tide-domain/suggestions/Draft"
import { SuggestionEventData, SuggestionEventKind } from "@envoyos/tide-domain/suggestions/Events"
import { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import { Priority, SuggestionStatus } from "@envoyos/tide-domain/suggestions/Lifecycle"
import { Outcome } from "@envoyos/tide-domain/suggestions/Outcome"
import { SuggestionLink } from "@envoyos/tide-domain/suggestions/Suggestion"
import { Tags } from "@envoyos/tide-domain/tags/Tags"
import { sql } from "drizzle-orm"
import { foreignKey, index, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { conversations } from "../ask/tables.ts"
import { cycles } from "../cycles/tables.ts"
import { experiments } from "../experiments/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Suggestions for the user's accounts, as they stand now; how they got there is in `suggestion_events`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const suggestions = tideSchema.table("suggestions", {
  userId: userId(),
  id: typeId("suggestion")("id").notNull(),
  accountId: typeId("account")("account_id").notNull(),
  kind: text("kind", { enum: SuggestionKind.literals }).notNull(),
  status: text("status", { enum: SuggestionStatus.literals }).notNull(),
  // The author's draft; the owner's version sits beside it once they edit it.
  draft: jsonbSchema(Draft)("draft").notNull(),
  yourDraft: jsonbSchema(Schema.NullOr(Draft))("your_draft"),
  why: text("why"),
  priority: text("priority", { enum: Priority.literals }).notNull(),
  targetPostId: text("target_post_id"),
  targetAuthorId: text("target_author_id"),
  suggestedAt: dateTimeUtc("suggested_at"),
  scheduledAt: dateTimeUtc("scheduled_at"),
  expiresAt: dateTimeUtc("expires_at").notNull(),
  postedPostId: text("posted_post_id"),
  postedAt: dateTimeUtc("posted_at"),
  match: jsonbSchema(Schema.NullOr(Match))("match"),
  outcome: jsonbSchema(Schema.NullOr(Outcome))("outcome"),
  origin: jsonbSchema(Origin)("origin").notNull(),
  // The latest `noted` event's text, so lists show it without reading the log.
  lastNote: text("last_note"),
  // The cycle that made it, for the cycle's counts and `tide_suggestions_list`'s filter.
  cycleId: typeId("cycle")("cycle_id"),
  // The Ask conversation it came from; deleting the conversation clears it first (`Conversations.delete`).
  conversationId: typeId("conversation")("conversation_id"),
  // The nightly tagger's reading of its draft.
  tags: jsonbSchema(Schema.NullOr(Tags))("tags"),
  // What it repurposes or is part of; `null` for none, so rows from before the column read as none.
  links: jsonbSchema(Schema.NullOr(Schema.Array(SuggestionLink)))("links"),
  // The experiment it is written for, and the arm.
  experimentId: typeId("experiment")("experiment_id"),
  arm: text("arm"),
  createdAt: dateTimeUtc("created_at").notNull(),
  updatedAt: dateTimeUtc("updated_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  index("suggestions_user_account_status_priority_idx").on(
    table.userId,
    table.accountId,
    table.status,
    table.priority
  ),
  index("suggestions_user_account_created_idx").on(table.userId, table.accountId, table.createdAt),
  index("suggestions_user_target_idx").on(table.userId, table.targetPostId),
  index("suggestions_user_posted_idx").on(table.userId, table.postedPostId),
  // The expiry sweep reads open suggestions past their time, across users.
  index("suggestions_status_expires_idx").on(table.status, table.expiresAt),
  // One open reply, mention reply or quote per account and post: a second is `Conflict` with the first's id.
  uniqueIndex("suggestions_user_account_open_target_idx").on(table.userId, table.accountId, table.targetPostId).where(
    sql`${table.status} in ('proposed', 'kept', 'scheduled') and ${table.kind} in ('reply', 'mentionReply', 'quote')`
  ),
  index("suggestions_user_cycle_idx").on(table.userId, table.cycleId),
  index("suggestions_user_experiment_idx").on(table.userId, table.experimentId),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  // No `onDelete`: cycles go only with their user, whose cascade removes both.
  foreignKey({ columns: [table.userId, table.cycleId], foreignColumns: [cycles.userId, cycles.id] }),
  foreignKey({
    columns: [table.userId, table.conversationId],
    foreignColumns: [conversations.userId, conversations.id]
  }),
  // No `onDelete`: experiments go only with their account or user, whose cascade removes both.
  foreignKey({ columns: [table.userId, table.experimentId], foreignColumns: [experiments.userId, experiments.id] })
])

/**
 * Every event in a suggestion's life, appended and never changed.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const suggestionEvents = tideSchema.table("suggestion_events", {
  userId: userId(),
  id: typeId("sevent")("id").notNull(),
  suggestionId: typeId("suggestion")("suggestion_id").notNull(),
  at: dateTimeUtc("at").notNull(),
  by: jsonbSchema(Origin)("by").notNull(),
  kind: text("kind", { enum: SuggestionEventKind.literals }).notNull(),
  data: jsonbSchema(SuggestionEventData)("data").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  // Feedback reads the events since a time.
  index("suggestion_events_user_at_idx").on(table.userId, table.at),
  index("suggestion_events_user_suggestion_idx").on(table.userId, table.suggestionId, table.at),
  foreignKey({ columns: [table.userId, table.suggestionId], foreignColumns: [suggestions.userId, suggestions.id] })
    .onDelete("cascade")
])
