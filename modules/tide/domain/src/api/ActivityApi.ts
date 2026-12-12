/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { ActivityItem, BrowsingSession, OpenedLink, ReadPost, SearchDone, VideoWatched } from "../activity/Activity.ts"
import { Authentication } from "../Auth.ts"
import { Forbidden, InvalidRequest, NotFound } from "../Errors.ts"
import { Page, PageQuery } from "../Page.ts"
import { AccountQuery, SinceQuery } from "../Queries.ts"

const query = { ...AccountQuery, ...SinceQuery, ...PageQuery }
const error = [Forbidden, NotFound, InvalidRequest]

/**
 * What the user did on X with one of their accounts, newest first: everything in order (`kinds` a comma-separated
 * subset of `action,read,click,search,video`), sessions, posts lingered on (`minDwell` in milliseconds, 2000 by
 * default), links opened, searches with what they opened, and videos. A session or a device with `read`; another
 * user's account is `NotFound`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class ActivityApi extends HttpApiGroup.make("activity").add(
  HttpApiEndpoint.get("timeline", "/activity/timeline", {
    query: { ...query, kinds: Schema.optionalKey(Schema.String) },
    success: Page(ActivityItem),
    error
  }),
  HttpApiEndpoint.get("sessions", "/activity/sessions", { query, success: Page(BrowsingSession), error }),
  HttpApiEndpoint.get("reading", "/activity/reading", {
    query: {
      ...query,
      minDwell: Schema.optionalKey(Schema.NumberFromString.check(Schema.isInt(), Schema.isGreaterThanOrEqualTo(0)))
    },
    success: Page(ReadPost),
    error
  }),
  HttpApiEndpoint.get("links", "/activity/links", { query, success: Page(OpenedLink), error }),
  HttpApiEndpoint.get("searches", "/activity/searches", { query, success: Page(SearchDone), error }),
  HttpApiEndpoint.get("videos", "/activity/videos", { query, success: Page(VideoWatched), error })
).middleware(Authentication) {}
