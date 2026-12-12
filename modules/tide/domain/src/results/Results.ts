/**
 * How the user's own posts did: X's analytics over time, who engaged, what works against the median, the audience
 * and follower growth.
 *
 * @since 0.0.1
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { MetricSnapshot, PostCard } from "../library/PostCard.ts"
import { PostTags } from "../tags/Tags.ts"
import { XUser } from "../x/XUser.ts"

/**
 * A post's analytics as captured at `at`: impressions and every figure X gave (`Engagements`, `ProfileVisits`,
 * `UrlClicks`, `Follows`, …).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class AnalyticsPoint
  extends Schema.Class<AnalyticsPoint>("@envoyos/tide-domain/results/Results/AnalyticsPoint")({
    at: Schema.DateTimeUtc,
    impressions: Schema.Int,
    metrics: Schema.Record(Schema.String, Schema.Number)
  })
{}

/**
 * One of the account's posts with its latest analytics and the first captured past 24 and 72 hours.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PostResult extends Schema.Class<PostResult>("@envoyos/tide-domain/results/Results/PostResult")({
  card: PostCard,
  latest: Schema.NullOr(AnalyticsPoint),
  after24h: Schema.NullOr(AnalyticsPoint),
  after72h: Schema.NullOr(AnalyticsPoint)
}) {}

/**
 * A post's whole story: analytics and counts over time, and the people who engaged.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class PostStory extends Schema.Class<PostStory>("@envoyos/tide-domain/results/Results/PostStory")({
  card: PostCard,
  analytics: Schema.Array(AnalyticsPoint),
  metrics: Schema.Array(MetricSnapshot),
  engagers: Schema.Array(Schema.Struct({ person: XUser, kind: Schema.String, at: Schema.DateTimeUtc })),
  /** Its tags, by the tagger or the owner; `null` until tagged. */
  tags: Schema.NullOr(PostTags).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(null)),
    Schema.withConstructorDefault(Effect.succeed(null))
  )
}) {}

/**
 * What works for an account over a window, against its median.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Patterns extends Schema.Class<Patterns>("@envoyos/tide-domain/results/Results/Patterns")({
  overall: Schema.Struct({ posts: Schema.Int, medianImpressions: Schema.Number, medianEngagementRate: Schema.Number }),
  groups: Schema.Array(Schema.Struct({
    dimension: Schema.Literals(["format", "topic", "length", "hour", "weekday", "link", "kind"]),
    value: Schema.String,
    posts: Schema.Int,
    medianImpressions: Schema.Number,
    medianEngagementRate: Schema.Number,
    lift: Schema.Number
  }))
}) {}

const Slot = Schema.Struct({ weekday: Schema.Int, hour: Schema.Int, activity: Schema.Number })

/**
 * The account's audience: activity by hour of the week (in the user's time zone), the best hours to post, and who
 * they are (country, age, gender, network, app) over the window.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Audience extends Schema.Class<Audience>("@envoyos/tide-domain/results/Results/Audience")({
  timeZone: Schema.String,
  heatmap: Schema.Array(Slot),
  bestTimes: Schema.Array(Slot),
  breakdown: Schema.Array(Schema.Struct({ dimension: Schema.String, value: Schema.String, count: Schema.Int })),
  byMetric: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({ metric: Schema.String, dimension: Schema.String, value: Schema.String, count: Schema.Int })
    )
  )
}) {}

/**
 * The account's followers day by day, and its posts that brought the most follows.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class Growth extends Schema.Class<Growth>("@envoyos/tide-domain/results/Results/Growth")({
  daily: Schema.optionalKey(Schema.Array(Schema.Struct({
    day: Schema.DateTimeUtc,
    metrics: Schema.Record(Schema.String, Schema.Number)
  }))),
  followers: Schema.Array(Schema.Struct({ day: Schema.DateTimeUtc, followers: Schema.Int })),
  markers: Schema.Array(Schema.Struct({ card: PostCard, follows: Schema.Int, impressions: Schema.Int }))
}) {}
