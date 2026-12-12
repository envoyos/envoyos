/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { AccountProgress } from "../cadence/Cadence.ts"
import { Forbidden, InvalidRequest, NotFound } from "../Errors.ts"
import { HealthDay, HealthToday } from "../health/Health.ts"
import { AccountId, XPostId } from "../Ids.ts"
import { Page, PageQuery } from "../Page.ts"
import { AccountQuery, SinceQuery, WindowQuery } from "../Queries.ts"
import { BestTimesGrid } from "../results/BestTimes.ts"
import { ByTag } from "../results/ByTag.ts"
import { Audience, Growth, Patterns, PostResult, PostStory } from "../results/Results.ts"
import { SourceStat } from "../suggestions/SourceStats.ts"
import { PostTags, PostTagsInput } from "../tags/Tags.ts"

/**
 * What works reads 28 or 90 days (28 by default).
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const StatsWindow = Schema.Literals(["28", "90"])

/**
 * How one of the user's accounts' own posts did, from X's analytics pages: its posts newest first with 24 and 72 hour
 * checkpoints, one post's whole story, what works against its median (90 days by default) and by tag (28 or 90), its
 * suggestions by source, the best times to post, its daily health (28 days by default) and today's flags for Home,
 * today's progress against each account's cadence, its audience (28 days) and its follower growth (90 days); the owner
 * corrects a post's tags. Only a verified account has posts of its own: any other answers empty. A session or a device
 * with `read`; tags take `write`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class ResultsApi extends HttpApiGroup.make("results").add(
  HttpApiEndpoint.get("posts", "/results/posts", {
    query: { ...AccountQuery, ...SinceQuery, ...PageQuery },
    success: Page(PostResult),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("post", "/results/posts/:id", {
    params: { id: XPostId },
    success: PostStory,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("patterns", "/results/patterns", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Patterns,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("audience", "/results/audience", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Audience,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("growth", "/results/growth", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Growth,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("byTag", "/results/by-tag", {
    query: { ...AccountQuery, days: Schema.optionalKey(StatsWindow) },
    success: ByTag,
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("sources", "/results/sources", {
    query: { account: Schema.optionalKey(AccountId), days: Schema.optionalKey(StatsWindow) },
    success: Schema.Array(SourceStat),
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.put("tags", "/results/posts/:id/tags", {
    params: { id: XPostId },
    payload: PostTagsInput,
    success: PostTags,
    error: [Forbidden, NotFound, InvalidRequest]
  }),
  HttpApiEndpoint.get("progress", "/results/progress", {
    query: { account: Schema.optionalKey(AccountId) },
    success: Schema.Array(AccountProgress),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("health", "/results/health", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Schema.Array(HealthDay),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("healthToday", "/results/health/today", {
    success: Schema.Array(HealthToday),
    error: [Forbidden]
  }),
  HttpApiEndpoint.get("bestTimes", "/results/best-times", {
    query: AccountQuery,
    success: BestTimesGrid,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
