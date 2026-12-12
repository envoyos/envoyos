/**
 * What X shows an account: the mix of its For You, the trends and people X pushes, and how focused the account is.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import { PostCard } from "../library/PostCard.ts"
import { XUser } from "../x/XUser.ts"

/**
 * An account's For You over a window: how much came from people it follows, was recommended or promoted, the topics
 * (the account's pillars) and the accounts X pushed most.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class FeedMix extends Schema.Class<FeedMix>("@envoyos/tide-domain/feeds/Feeds/FeedMix")({
  posts: Schema.Int,
  followed: Schema.Int,
  recommended: Schema.Int,
  promoted: Schema.Int,
  topics: Schema.Array(Schema.Struct({ topic: Schema.String, posts: Schema.Int })),
  pushed: Schema.Array(Schema.Struct({ person: XUser, posts: Schema.Int }))
}) {}

/**
 * A trend as an account saw it over a window: first and last seen, its best place, how many times.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class TrendSeen extends Schema.Class<TrendSeen>("@envoyos/tide-domain/feeds/Feeds/TrendSeen")({
  name: Schema.String,
  context: Schema.NullOr(Schema.String),
  promoted: Schema.Boolean,
  firstSeenAt: Schema.DateTimeUtc,
  lastSeenAt: Schema.DateTimeUtc,
  bestPosition: Schema.Int,
  times: Schema.Int
}) {}

/**
 * A person X recommended to an account over a window, how often, and whether the account follows them now.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Recommended extends Schema.Class<Recommended>("@envoyos/tide-domain/feeds/Feeds/Recommended")({
  person: XUser,
  times: Schema.Int,
  lastAt: Schema.DateTimeUtc,
  follows: Schema.Boolean
}) {}

/**
 * The account's niche score: of its latest originals (newest first), the share on its pillars.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class NicheScore extends Schema.Class<NicheScore>("@envoyos/tide-domain/feeds/Feeds/NicheScore")({
  pillars: Schema.Array(Schema.String),
  posts: Schema.Int,
  onTopic: Schema.Int,
  share: Schema.NullOr(Schema.Number),
  level: Schema.NullOr(Schema.Literals(["scattered", "focused", "strong", "pure"])),
  latest: Schema.Array(Schema.Struct({ card: PostCard, onTopic: Schema.Boolean }))
}) {}
