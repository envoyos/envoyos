/**
 * Posts as tide shows them: a card (the post, its author, the post it quotes), its history (counts at each sighting,
 * where feeds served it) and its thread.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { AccountId, XPostId } from "../Ids.ts"
import { Surface } from "../x/Surface.ts"
import { XPost, XPostState } from "../x/XPost.ts"
import { XUser } from "../x/XUser.ts"

/**
 * A post with its author and the post it quotes, as tide last saw them; an author or a quoted post tide never saw is
 * `null`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PostCard extends Schema.Class<PostCard>("@envoyos/uikit/examples/domain/library/PostCard/PostCard")({
  post: XPost,
  author: Schema.NullOr(XUser),
  quoted: Schema.NullOr(Schema.Struct({ post: XPost, author: Schema.NullOr(XUser) }))
}) {}

/**
 * A post's counts at one sighting.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class MetricSnapshot
  extends Schema.Class<MetricSnapshot>("@envoyos/uikit/examples/domain/library/PostCard/MetricSnapshot")({
    at: Schema.DateTimeUtc,
    views: Schema.NullOr(Schema.Int),
    likes: Schema.Int,
    replies: Schema.Int,
    reposts: Schema.Int,
    quotes: Schema.Int,
    bookmarks: Schema.Int
  })
{}

/**
 * Where a feed served a post to one of the user's accounts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Sighting extends Schema.Class<Sighting>("@envoyos/uikit/examples/domain/library/PostCard/Sighting")({
  accountId: AccountId,
  surface: Surface,
  position: Schema.Int,
  promoted: Schema.Boolean,
  socialContext: Schema.NullOr(Schema.String),
  at: Schema.DateTimeUtc
}) {}

/**
 * How fast a post grew between its first and last sightings, per hour.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const GrowthRate = Schema.Struct({
  hours: Schema.Number,
  viewsPerHour: Schema.NullOr(Schema.Number),
  engagementsPerHour: Schema.Number
})

/**
 * A post in full: its card, counts over time, every sighting, what each account did to it, and its growth.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PostDetail extends Schema.Class<PostDetail>("@envoyos/uikit/examples/domain/library/PostCard/PostDetail")({
  card: PostCard,
  metrics: Schema.Array(MetricSnapshot),
  sightings: Schema.Array(Sighting),
  states: Schema.Array(Schema.Struct({ accountId: AccountId, ...XPostState.fields })),
  growth: Schema.NullOr(GrowthRate)
}) {}

/**
 * A conversation: its posts oldest first, the people in it, and which of the user's accounts took part.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Thread extends Schema.Class<Thread>("@envoyos/uikit/examples/domain/library/PostCard/Thread")({
  conversationId: XPostId,
  posts: Schema.Array(PostCard),
  participants: Schema.Array(XUser),
  accounts: Schema.Array(AccountId)
}) {}

/**
 * A post as a feed served it: where, at which place, whether as an ad.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class FeedEntry extends Schema.Class<FeedEntry>("@envoyos/uikit/examples/domain/library/PostCard/FeedEntry")({
  card: PostCard,
  surface: Surface,
  position: Schema.Int,
  promoted: Schema.Boolean,
  socialContext: Schema.NullOr(Schema.String),
  at: Schema.DateTimeUtc
}) {}

/**
 * A post growing fast among those the user's accounts saw.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class TrendingPost
  extends Schema.Class<TrendingPost>("@envoyos/uikit/examples/domain/library/PostCard/TrendingPost")({
    card: PostCard,
    growth: GrowthRate
  })
{}

/**
 * A post the user kept: bookmarked on X by some of their accounts, or remembered in tide (`remembered` active memory
 * entries about it).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class SavedPost extends Schema.Class<SavedPost>("@envoyos/uikit/examples/domain/library/PostCard/SavedPost")({
  card: PostCard,
  bookmarkedBy: Schema.Array(AccountId),
  remembered: Schema.Int
}) {}
