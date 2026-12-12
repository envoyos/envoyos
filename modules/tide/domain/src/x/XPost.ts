/**
 * Posts on X as tide reads them from X's web app: text (long posts in full), entities, media, link cards, polls,
 * articles, quotes, reposts, replies, edits and counts. Media and images are X's URLs, shown from X.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { XPostId, XUserId } from "../Ids.ts"

/** A range of code points in a post's text, as X counts them: `[start, end)`. */
const Indices = Schema.Tuple([Schema.Int, Schema.Int])

/**
 * The links, mentions, hashtags and cashtags in a post's text, at their positions.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XEntities = Schema.Struct({
  urls: Schema.Array(Schema.Struct({
    /** X's short link, as it stands in the text. */
    url: Schema.String,
    expandedUrl: Schema.String,
    displayUrl: Schema.String,
    indices: Indices
  })),
  mentions: Schema.Array(Schema.Struct({ handle: Schema.String, xUserId: Schema.NullOr(XUserId), indices: Indices })),
  hashtags: Schema.Array(Schema.Struct({ text: Schema.String, indices: Indices })),
  cashtags: Schema.Array(Schema.Struct({ text: Schema.String, indices: Indices }))
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XEntities = typeof XEntities.Type

/**
 * A photo, or a video or GIF: its poster, length and every variant X serves (MP4s by bitrate, and the HLS playlist).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XMedia = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("photo"),
    mediaKey: Schema.String,
    url: Schema.String,
    width: Schema.Int,
    height: Schema.Int,
    altText: Schema.NullOr(Schema.String)
  }),
  Schema.Struct({
    kind: Schema.Literals(["video", "gif"]),
    mediaKey: Schema.String,
    posterUrl: Schema.String,
    width: Schema.Int,
    height: Schema.Int,
    altText: Schema.NullOr(Schema.String),
    durationMs: Schema.NullOr(Schema.Int),
    variants: Schema.Array(Schema.Struct({
      url: Schema.String,
      contentType: Schema.String,
      bitrate: Schema.NullOr(Schema.Int)
    }))
  })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XMedia = typeof XMedia.Type

/**
 * An image as X describes it: URL, size and alt text.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XImage = Schema.Struct({
  url: Schema.String,
  width: Schema.Int,
  height: Schema.Int,
  altText: Schema.NullOr(Schema.String)
})

/**
 * A link card: the kind X renders (`summary`, `summary_large_image`, `player`, …), where it links, and what it shows.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XCard = Schema.Struct({
  kind: Schema.String,
  url: Schema.NullOr(Schema.String),
  title: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  domain: Schema.NullOr(Schema.String),
  image: Schema.NullOr(XImage)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XCard = typeof XCard.Type

/**
 * A poll: its choices with their votes (when X shows them), when it ends, and whether its counts are final.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XPoll = Schema.Struct({
  choices: Schema.Array(Schema.Struct({ label: Schema.String, votes: Schema.NullOr(Schema.Int) })),
  endsAt: Schema.NullOr(Schema.DateTimeUtc),
  final: Schema.Boolean
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XPoll = typeof XPoll.Type

/**
 * An X Article a post carries: title, preview, cover and when it was published; its full text when the capture held
 * it (X sends it on the article's own page).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XArticle = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  previewText: Schema.NullOr(Schema.String),
  coverUrl: Schema.NullOr(Schema.String),
  publishedAt: Schema.NullOr(Schema.DateTimeUtc),
  text: Schema.NullOr(Schema.String)
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XArticle = typeof XArticle.Type

/**
 * A post's counts when it was seen. Views are absent on old posts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XCounts = Schema.Struct({
  views: Schema.NullOr(Schema.Int),
  likes: Schema.Int,
  replies: Schema.Int,
  reposts: Schema.Int,
  quotes: Schema.Int,
  bookmarks: Schema.Int
})

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XCounts = typeof XCounts.Type

/**
 * A post. `text` is the whole text (a long post's in full); `displayRange` is the part X shows (a reply's leading
 * mentions and a trailing media link are outside it); entities' indices count code points in `text`. A repost is a
 * post of its own pointing at the original (`repostOf`).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class XPost extends Schema.Class<XPost>("@envoyos/tide-domain/x/XPost/XPost")({
  id: XPostId,
  authorId: XUserId,
  text: Schema.String,
  displayRange: Indices,
  entities: XEntities,
  lang: Schema.NullOr(Schema.String),
  createdAt: Schema.DateTimeUtc,
  conversationId: Schema.NullOr(XPostId),
  replyTo: Schema.NullOr(Schema.Struct({
    postId: XPostId,
    userId: Schema.NullOr(XUserId),
    handle: Schema.NullOr(Schema.String)
  })),
  quoteOf: Schema.NullOr(XPostId),
  repostOf: Schema.NullOr(XPostId),
  /** A post over X's short limit, read from its full note. */
  isLong: Schema.Boolean,
  media: Schema.Array(XMedia),
  card: Schema.NullOr(XCard),
  poll: Schema.NullOr(XPoll),
  article: Schema.NullOr(XArticle),
  counts: XCounts,
  /** Every version's id when the post was edited, oldest first; empty when it never was. */
  editIds: Schema.Array(XPostId),
  /** A community note's text, when one is shown. */
  communityNote: Schema.NullOr(Schema.String),
  sensitive: Schema.Boolean
}) {}

/**
 * What the account that saw a post had done to it: liked, bookmarked or reposted.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const XPostState = Schema.Struct({ liked: Schema.Boolean, bookmarked: Schema.Boolean, reposted: Schema.Boolean })

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type XPostState = typeof XPostState.Type

/**
 * A post's text as people read it: X sends `<`, `>` and `&` escaped (and counts entity indices on the escaped text),
 * so every place that shows X's text as plain text reads it through this.
 *
 * **Example** (An ampersand)
 *
 * ```ts import.meta.vitest
 * import { assert } from "@effect/vitest"
 * import { unescapeText } from "@envoyos/tide-domain/x/XPost"
 *
 * assert.strictEqual(unescapeText("Q&amp;A &lt;3"), "Q&A <3")
 * ```
 *
 * @stability unstable
 * @category rendering
 * @since 0.0.1
 */
export const unescapeText = (text: string): string =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")
