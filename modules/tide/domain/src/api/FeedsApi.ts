/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Forbidden, NotFound } from "../Errors.ts"
import { FeedMix, NicheScore, Recommended, TrendSeen } from "../feeds/Feeds.ts"
import { AccountQuery, WindowQuery } from "../Queries.ts"

/**
 * What X shows one of the user's accounts: its For You mix (7 days by default), the trends it saw (1 day), the people
 * X recommended (30 days), and its niche score. A session or a device with `read`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class FeedsApi extends HttpApiGroup.make("feeds").add(
  HttpApiEndpoint.get("mix", "/feeds/mix", {
    query: { ...AccountQuery, ...WindowQuery },
    success: FeedMix,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("trends", "/feeds/trends", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Schema.Array(TrendSeen),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("recommendations", "/feeds/recommendations", {
    query: { ...AccountQuery, ...WindowQuery },
    success: Schema.Array(Recommended),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("niche", "/feeds/niche", {
    query: AccountQuery,
    success: NicheScore,
    error: [Forbidden, NotFound]
  })
).middleware(Authentication) {}
