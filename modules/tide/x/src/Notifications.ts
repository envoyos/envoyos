/**
 * X's notifications read into what happened to the user's account: likes, reposts and follows with the people who did
 * them and the posts involved, and X's own messages (recommendations, account news).
 *
 * @since 0.0.1
 */
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"

/**
 * What a notification was about, from X's icon: someone liked, reposted or followed; X recommends a post or a person;
 * or X's news about the account.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type NotificationKind = "like" | "repost" | "follow" | "recommendation" | "account" | "other"

const KINDS: Readonly<Record<string, NotificationKind>> = {
  heart_icon: "like",
  retweet_icon: "repost",
  person_icon: "follow",
  recommendation_icon: "recommendation",
  bell_icon: "recommendation",
  verified_notable_icon: "account",
  milestone_icon: "account",
  security_alert_icon: "account"
}

/**
 * A notification: X's id for it, what it was about, its text and link, when, the people who acted, and the posts
 * involved.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface XNotification {
  readonly id: string
  readonly kind: NotificationKind
  readonly icon: string
  readonly message: string
  readonly url: string | null
  readonly at: DateTime.Utc
  readonly actorIds: ReadonlyArray<XUserId>
  readonly postIds: ReadonlyArray<XPostId>
}

const textAt = (value: unknown, ...path: ReadonlyArray<string>): string | undefined => {
  let current = value
  for (const key of path) current = Predicate.hasProperty(current, key) ? current[key] : undefined
  return Predicate.isString(current) ? current : undefined
}

const listAt = (value: unknown, key: string): ReadonlyArray<unknown> =>
  Predicate.hasProperty(value, key) && Array.isArray(value[key]) ? value[key] : []

// X sends the time as milliseconds, as a number or as text, or as an ISO date.
const timeOf = (value: unknown): DateTime.Utc | undefined => {
  const input = Predicate.isString(value) && /^\d+$/.test(value) ? Number(value) : value
  if (!Predicate.isNumber(input) && !Predicate.isString(input)) return undefined
  return Option.getOrUndefined(DateTime.make(input).pipe(Option.map(DateTime.toUtc)))
}

// A person or post a notification names: under `user_results` or `tweet_results` in X's older shape, `id_results` in
// its current one.
const idOf = (ref: unknown, results: string): string | undefined => {
  const holder = Predicate.hasProperty(ref, results) ? ref[results] : Predicate.hasProperty(ref, "id_results")
    ? ref.id_results
    : undefined
  const result = Predicate.hasProperty(holder, "result") ? holder.result : undefined
  const inner = Predicate.hasProperty(result, "tweet") ? result.tweet : result
  return textAt(inner, "rest_id") ?? textAt(holder, "rest_id")
}

const ENTRY_ID = /^notification-(.+)$/

/**
 * The notifications in a `NotificationsTimeline` response, newest first as X lists them. Posts that mention or reply
 * to the account come as posts in the same response, read with the other posts.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const notificationsOf = (body: unknown): ReadonlyArray<XNotification> => {
  const found: Array<XNotification> = []
  // X's current shape gives a notification no id of its own: it is in its entry's (`notification-<id>`).
  const walk = (value: unknown, entryId: string | undefined): void => {
    if (Array.isArray(value)) return value.forEach((item) => walk(item, entryId))
    if (!Predicate.isObject(value)) return
    const inEntry = textAt(value, "entry_id")?.match(ENTRY_ID)?.[1] ?? entryId
    if (textAt(value, "__typename") === "TimelineNotification") {
      const id = textAt(value, "id") ?? inEntry
      const icon = textAt(value, "notification_icon") ?? textAt(value, "icon") ?? "unknown"
      const at = timeOf(Predicate.hasProperty(value, "timestamp_ms") ? value.timestamp_ms : undefined)
      const template = Predicate.hasProperty(value, "template") ? value.template : undefined
      if (id !== undefined && at !== undefined) {
        found.push({
          id,
          kind: KINDS[icon] ?? "other",
          icon,
          message: textAt(value, "rich_message", "text") ?? "",
          url: textAt(value, "notification_url", "url") ?? textAt(value, "url", "url") ?? null,
          at,
          actorIds: listAt(template, "from_users").flatMap((ref) => {
            const userId = idOf(ref, "user_results")
            return userId === undefined ? [] : [userId as XUserId]
          }),
          postIds: listAt(template, "target_objects").flatMap((ref) => {
            const postId = idOf(ref, "tweet_results")
            return postId === undefined ? [] : [postId as XPostId]
          })
        })
      }
    }
    for (const child of Object.values(value)) walk(child, inEntry)
  }
  walk(body, undefined)
  return found
}
