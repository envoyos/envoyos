import { Origin } from "@envoyos/tide-domain/Origin"
import { PostFormat } from "@envoyos/tide-domain/tags/Tags"
import { foreignKey, integer, primaryKey, text } from "drizzle-orm/pg-core"
import * as Schema from "effect/Schema"
import { dateTimeUtc, jsonbSchema } from "../../platform/db/columns.ts"
import { tideSchema } from "../../platform/db/TideSchema.ts"
import { posts } from "../posts/tables.ts"
import { userId } from "../users/tables.ts"

/**
 * Tags on the accounts' own posts: hook, format, topics and length, by the nightly tagger (`by` a model, at
 * `tagger_version`) or the owner, whose tags the tagger never overwrites.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const postTags = tideSchema.table("post_tags", {
  userId: userId(),
  xPostId: text("x_post_id").notNull(),
  hook: text("hook").notNull(),
  format: text("format", { enum: PostFormat.literals }).notNull(),
  topics: jsonbSchema(Schema.Array(Schema.String))("topics").notNull(),
  length: text("length").notNull(),
  by: jsonbSchema(Origin)("by").notNull(),
  taggerVersion: integer("tagger_version").notNull(),
  taggedAt: dateTimeUtc("tagged_at").notNull()
}, (table) => [
  primaryKey({ columns: [table.userId, table.xPostId] }),
  foreignKey({ columns: [table.userId, table.xPostId], foreignColumns: [posts.userId, posts.xPostId] }).onDelete(
    "cascade"
  )
])
