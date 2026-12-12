/**
 * X's analytics for the account signed in, read into series: each post's metrics, the account's daily engagement by
 * type, the hourly activity of its audience with who they are, and its videos' playback.
 *
 * @since 0.0.1
 */
import type { XPostId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"

/**
 * A post's metrics as X's analytics give them (`Impressions`, `Likes`, `Engagements`, `ProfileVisits`, `UrlClicks`,
 * …), a metric X leaves without a value being 0.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface PostMetrics {
  readonly postId: XPostId
  readonly metrics: Readonly<Record<string, number>>
}

/**
 * One count of a daily or hourly series: when (the day's or the hour's start, UTC), what was counted, and how many.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SeriesPoint {
  readonly at: DateTime.Utc
  readonly metric: string
  readonly count: number
}

/**
 * A daily count of engagement split by who engaged: verified or not (the account overview).
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface EngagementPoint extends SeriesPoint {
  readonly verified: boolean
}

/**
 * A daily count of engagement by one part of the audience: a country, or an age band, gender, app and whether they
 * follow the account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AudiencePoint extends SeriesPoint {
  readonly dimension: "country" | "age" | "gender" | "network" | "app"
  readonly value: string
}

const at = (value: unknown, ...path: ReadonlyArray<string>): unknown => {
  let current = value
  for (const key of path) current = Predicate.hasProperty(current, key) ? current[key] : undefined
  return current
}

const list = (value: unknown, ...path: ReadonlyArray<string>): ReadonlyArray<unknown> => {
  const found = at(value, ...path)
  return Array.isArray(found) ? found : []
}

const user = (body: unknown) => at(body, "data", "viewer_v2", "user_results", "result")

const timeOf = (value: unknown): DateTime.Utc | undefined => {
  const input = Predicate.isString(value) && /^\d+$/.test(value) ? Number(value) : value
  if (!Predicate.isNumber(input) && !Predicate.isString(input)) return undefined
  return Option.getOrUndefined(DateTime.make(input).pipe(Option.map(DateTime.toUtc)))
}

const numberOf = (value: unknown) => Predicate.isNumber(value) ? value : Predicate.isString(value) ? Number(value) : 0

/**
 * Each post's metrics in a `contentPageQuery` response.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const postMetricsOf = (body: unknown): ReadonlyArray<PostMetrics> =>
  list(user(body), "tweets_results").flatMap((entry) => {
    const postId = at(entry, "rest_id")
    if (!Predicate.isString(postId)) return []
    const metrics = Object.fromEntries(
      list(entry, "result", "organic_metrics_total").flatMap((metric) => {
        const type = at(metric, "metric_type")
        return Predicate.isString(type) ? [[type, numberOf(at(metric, "metric_value"))]] : []
      })
    )
    return [{ postId: postId as XPostId, metrics }]
  })

/**
 * The account's daily engagement by type and by whether the engager is verified, from `accountOverviewDailyQuery`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const dailyEngagementOf = (body: unknown): ReadonlyArray<EngagementPoint> =>
  list(user(body), "current_time_series").flatMap((point) => {
    const time = timeOf(at(point, "timestamp"))
    const metric = at(point, "engagement_type")
    if (time === undefined || !Predicate.isString(metric)) return []
    return [{
      at: time,
      metric,
      count: numberOf(at(point, "count")),
      verified: at(point, "is_engaging_user_verified") === "true"
    }]
  })

/**
 * The audience's hourly activity (`organic_metrics_time_series`) and its daily engagement by country and by age,
 * gender, app and network, from `audienceOverviewDataQuery`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const audienceOf = (body: unknown): {
  readonly hourly: ReadonlyArray<SeriesPoint>
  readonly breakdown: ReadonlyArray<AudiencePoint>
} => {
  const result = user(body)
  const hourly = list(result, "organic_metrics_time_series").flatMap((point) => {
    const time = timeOf(at(point, "timestamp", "iso8601_time"))
    if (time === undefined) return []
    return list(point, "metric_values").flatMap((metric) => {
      const type = at(metric, "metric_type")
      return Predicate.isString(type) ? [{ at: time, metric: type, count: numberOf(at(metric, "metric_value")) }] : []
    })
  })
  const point = (entry: unknown, dimension: AudiencePoint["dimension"], value: unknown): Array<AudiencePoint> => {
    const time = timeOf(at(entry, "timestamp"))
    const metric = at(entry, "engagement_type")
    if (time === undefined || !Predicate.isString(metric) || !Predicate.isString(value)) return []
    return [{ at: time, metric, count: numberOf(at(entry, "count")), dimension, value }]
  }
  const breakdown = [
    ...list(result, "uec_country_metrics_daily_time_series_count").flatMap((entry) =>
      point(entry, "country", at(entry, "country"))
    ),
    ...list(result, "uec_metrics_daily_time_series_count").flatMap((entry) => [
      ...point(entry, "age", at(entry, "age")),
      ...point(entry, "gender", at(entry, "gender")),
      ...point(entry, "network", at(entry, "is_in_network") === "true" ? "inNetwork" : "outOfNetwork"),
      ...point(entry, "app", at(entry, "client_app_id"))
    ])
  ]
  return { hourly, breakdown }
}

/**
 * The account's videos' daily playback (`Playback25`, `Playback50`, `Playback75`, `PlaybackComplete`,
 * `PlaybackStart`, `VideoView`, `WatchTime`), from `mediaMetricsQuery`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const videoMetricsOf = (body: unknown): ReadonlyArray<SeriesPoint> =>
  list(user(body), "media_metrics_time_series_for_publisher", "metric_values").flatMap((day) => {
    const time = timeOf(at(day, "timestamp"))
    if (time === undefined) return []
    return list(day, "metric_values").flatMap((metric) => {
      const type = at(metric, "metric_type")
      return Predicate.isString(type) ? [{ at: time, metric: type, count: numberOf(at(metric, "metric_value")) }] : []
    })
  })
