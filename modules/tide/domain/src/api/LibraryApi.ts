/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, InvalidRequest, NotFound } from "../Errors.ts"
import { AccountId, XPostId } from "../Ids.ts"
import { FeedEntry, PostCard, PostDetail, SavedPost, Thread, TrendingPost } from "../library/PostCard.ts"
import { Page, PageQuery } from "../Page.ts"
import { AccountQuery, SinceQuery, WindowQuery } from "../Queries.ts"
import { Surface } from "../x/Surface.ts"

/**
 * What a search can be narrowed to: the account that saw the post, its author's handle, when it was posted, its
 * media, its likes, what the user did to it, where a feed served it.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const PostSearch = {
  q: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  account: Schema.optionalKey(AccountId),
  author: Schema.optionalKey(Schema.String),
  from: Schema.optionalKey(Schema.DateTimeUtcFromString),
  to: Schema.optionalKey(Schema.DateTimeUtcFromString),
  media: Schema.optionalKey(Schema.Literals(["photo", "video", "gif", "any"])),
  minLikes: Schema.optionalKey(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0))),
  did: Schema.optionalKey(Schema.Literals(["read", "opened", "liked", "replied", "bookmarked"])),
  surface: Schema.optionalKey(Surface)
}

/**
 * The post library: every post the user's accounts saw, searchable (ranked by relevance with `q`, newest first
 * without), each post in full with its history and thread, a feed as it was served, the fastest-growing posts, and the
 * posts the user kept (bookmarked, or remembered in memory). Reads take a session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class LibraryApi extends HttpApiGroup.make("library").add(
  HttpApiEndpoint.get("search", "/library/posts", {
    query: { ...PostSearch, ...PageQuery },
    success: Page(PostCard),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("get", "/library/posts/:id", {
    params: { id: XPostId },
    success: PostDetail,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("thread", "/library/posts/:id/thread", {
    params: { id: XPostId },
    success: Thread,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("feed", "/library/feed", {
    query: { ...AccountQuery, ...SinceQuery, ...PageQuery, surface: Schema.optionalKey(Surface) },
    success: Page(FeedEntry),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("trending", "/library/trending", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Schema.Array(TrendingPost),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("saved", "/library/saved", {
    query: PageQuery,
    success: Page(SavedPost),
    error: [Forbidden, InvalidRequest]
  })
).middleware(Authentication) {}
