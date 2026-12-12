/**
 * Tags on the accounts' own posts and on suggestions: the hook, the format, the topics and the length, read by the
 * nightly tagger (or set by the owner), so Growth can say which kinds of posts work.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"

/**
 * A post's shape.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PostFormat = Schema.Literals([
  "oneLiner",
  "take",
  "story",
  "list",
  "howTo",
  "question",
  "announcement",
  "thread",
  "meme",
  "media"
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PostFormat = typeof PostFormat.Type

/**
 * The tagging prompt's version: raising it has the tagger redo the tags an older one wrote.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.1
 */
export const TAGGER_VERSION = 1

/**
 * A post's or a suggestion's tags. `hook`, `topics` and `length` are free text.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Tags = Schema.Struct({
  hook: Schema.String.annotate({ description: "How the post opens, in a few words: a claim, a number, a question." }),
  format: PostFormat,
  topics: Schema.Array(Schema.String).annotate({ description: "One to three short topics, lowercase." }),
  length: Schema.String.annotate({ description: "short, medium or long" })
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Tags = typeof Tags.Type

/**
 * The owner's correction of a post's tags: the fields given replace the tagger's (an untagged post needs all four).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PostTagsInput = Schema.Struct({
  hook: Schema.optionalKey(Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(60))),
  format: Schema.optionalKey(PostFormat),
  topics: Schema.optionalKey(
    Schema.Array(Schema.String.check(Schema.isTrimmed(), Schema.isMinLength(1), Schema.isMaxLength(40))).check(
      Schema.isMaxLength(3)
    )
  ),
  length: Schema.optionalKey(Schema.Literals(["short", "medium", "long"]))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type PostTagsInput = typeof PostTagsInput.Type

/**
 * One of the accounts' posts' tags, and who set them: the tagger, or the owner (never overwritten).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PostTags extends Schema.Class<PostTags>("@envoyos/uikit/examples/domain/tags/Tags/PostTags")({
  ...Tags.fields,
  byOwner: Schema.Boolean,
  taggedAt: Schema.DateTimeUtc
}) {}
