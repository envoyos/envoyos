import { WindowDecision } from "@envoyos/tide-domain/windows/Window"
import { foreignKey, index, primaryKey, text } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { accounts } from "../accounts/tables.ts"
import { posts } from "../posts/tables.ts"
import { suggestions } from "../suggestions/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Fresh posts by someone in a circle, one row per account and post, claimed when a capture first shows them (so each
 * is judged once, ever), then what became of the window: its decision and why, its suggestion and when it pinged.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const replyWindows = tideSchema.table("reply_windows", {
  userId: userId(),
  accountId: typeId("account")("account_id").notNull(),
  postId: text("post_id").notNull(),
  authorId: text("author_id").notNull(),
  seenAt: dateTimeUtc("seen_at").notNull(),
  /** `null` while the window is being judged. */
  decision: text("decision", { enum: WindowDecision.literals }),
  reason: text("reason"),
  suggestionId: typeId("suggestion")("suggestion_id"),
  pingedAt: dateTimeUtc("pinged_at")
}, (table) => [
  primaryKey({ columns: [table.userId, table.accountId, table.postId] }),
  // The pings cap counts the day's pings.
  index("reply_windows_user_pinged_idx").on(table.userId, table.pingedAt),
  foreignKey({ columns: [table.userId, table.accountId], foreignColumns: [accounts.userId, accounts.id] })
    .onDelete("cascade"),
  foreignKey({ columns: [table.userId, table.postId], foreignColumns: [posts.userId, posts.xPostId] })
    .onDelete("cascade"),
  // No `onDelete`: suggestions go only with their account or user, whose cascade removes both.
  foreignKey({ columns: [table.userId, table.suggestionId], foreignColumns: [suggestions.userId, suggestions.id] })
])
