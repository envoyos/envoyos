/**
 * What the user did on X with an account, as tide saw it: actions, posts read, clicks, searches, videos, and the
 * sessions they fell in.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { PostCard } from "../library/PostCard.ts"
import { ActionKind, ClickKind } from "../x/XAction.ts"
import { XCard } from "../x/XPost.ts"
import { XUser } from "../x/XUser.ts"

/**
 * The kinds of activity: X's own requests (`action`), posts kept on screen (`read`), clicks, searches and videos.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ActivityKind = Schema.Literals(["action", "read", "click", "search", "video"])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ActivityKind = typeof ActivityKind.Type

/**
 * One thing done, newest first in a timeline; the post or person it was on when tide saw them.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ActivityItem = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("action"),
    at: Schema.DateTimeUtc,
    action: ActionKind,
    post: Schema.NullOr(PostCard),
    person: Schema.NullOr(XUser),
    text: Schema.NullOr(Schema.String)
  }),
  Schema.Struct({
    kind: Schema.Literal("read"),
    at: Schema.DateTimeUtc,
    dwellMs: Schema.Int,
    post: Schema.NullOr(PostCard)
  }),
  Schema.Struct({
    kind: Schema.Literal("click"),
    at: Schema.DateTimeUtc,
    click: ClickKind,
    post: Schema.NullOr(PostCard),
    href: Schema.NullOr(Schema.String),
    label: Schema.NullOr(Schema.String)
  }),
  Schema.Struct({
    kind: Schema.Literal("search"),
    at: Schema.DateTimeUtc,
    query: Schema.String,
    product: Schema.NullOr(Schema.String)
  }),
  Schema.Struct({
    kind: Schema.Literal("video"),
    at: Schema.DateTimeUtc,
    post: Schema.NullOr(PostCard),
    plays: Schema.Int,
    furthestS: Schema.Number,
    durationS: Schema.NullOr(Schema.Number),
    ended: Schema.Boolean
  })
])

/**
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ActivityItem = typeof ActivityItem.Type

/**
 * A browsing session: when, pages opened, posts read and engaged with, and how it went.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class BrowsingSession
  extends Schema.Class<BrowsingSession>("@envoyos/uikit/examples/domain/activity/Activity/BrowsingSession")({
    startedAt: Schema.DateTimeUtc,
    endedAt: Schema.DateTimeUtc,
    pages: Schema.Int,
    read: Schema.Int,
    engaged: Schema.Int,
    style: Schema.Literals(["scrolling", "reading", "engaging"]),
    engagedShare: Schema.NullOr(Schema.Number)
  })
{}

/**
 * A post the account lingered on: time on screen in all, how many times, when last, and whether it engaged.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ReadPost extends Schema.Class<ReadPost>("@envoyos/uikit/examples/domain/activity/Activity/ReadPost")({
  card: PostCard,
  dwellMs: Schema.Int,
  views: Schema.Int,
  lastReadAt: Schema.DateTimeUtc,
  engaged: Schema.Boolean
}) {}

/**
 * A link opened from X: where to, when, the post it was on and that post's link card.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class OpenedLink
  extends Schema.Class<OpenedLink>("@envoyos/uikit/examples/domain/activity/Activity/OpenedLink")({
    href: Schema.String,
    at: Schema.DateTimeUtc,
    post: Schema.NullOr(PostCard),
    linkCard: Schema.NullOr(XCard)
  })
{}

/**
 * A search, and the posts opened in the ten minutes after it.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class SearchDone
  extends Schema.Class<SearchDone>("@envoyos/uikit/examples/domain/activity/Activity/SearchDone")({
    query: Schema.String,
    product: Schema.NullOr(Schema.String),
    at: Schema.DateTimeUtc,
    opened: Schema.Array(PostCard)
  })
{}

/**
 * A video played: how often, how far, whether to the end.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class VideoWatched
  extends Schema.Class<VideoWatched>("@envoyos/uikit/examples/domain/activity/Activity/VideoWatched")({
    post: Schema.NullOr(PostCard),
    at: Schema.DateTimeUtc,
    plays: Schema.Int,
    furthestS: Schema.Number,
    durationS: Schema.NullOr(Schema.Number),
    ended: Schema.Boolean
  })
{}
