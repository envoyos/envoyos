import { index, integer, primaryKey, text, uniqueIndex } from "drizzle-orm/pg-core"
import { dateTimeUtc, typeId } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { userId } from "../users/tables.ts"

/**
 * Images tide keeps itself in object storage under the user's prefix: copies of their own posts' photos and video
 * posters (`source = post`, the `n`th of the post), and images uploaded for a draft (`source = draft`, of
 * `suggestion_id`; pending until `confirmed_at`), and screenshots of posts given to Ask (`source = screenshot`). `bytes` counts towards the user's storage limit, a pending upload's
 * by the size it declared.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const storedMedia = tideSchema.table("stored_media", {
  userId: userId(),
  id: typeId("media")("id").notNull(),
  source: text("source", { enum: ["post", "draft", "screenshot"] }).notNull(),
  xPostId: text("x_post_id"),
  n: integer("n"),
  suggestionId: typeId("suggestion")("suggestion_id"),
  key: text("key").notNull(),
  contentType: text("content_type").notNull(),
  bytes: integer("bytes").notNull(),
  width: integer("width"),
  height: integer("height"),
  /** Where X served it (a post's copy). */
  sourceUrl: text("source_url"),
  createdAt: dateTimeUtc("created_at").notNull(),
  confirmedAt: dateTimeUtc("confirmed_at")
}, (table) => [
  primaryKey({ columns: [table.userId, table.id] }),
  uniqueIndex("stored_media_user_post_n_idx").on(table.userId, table.xPostId, table.n),
  index("stored_media_user_suggestion_idx").on(table.userId, table.suggestionId)
])
