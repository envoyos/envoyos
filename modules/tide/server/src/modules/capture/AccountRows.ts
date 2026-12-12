// The rows a read capture gives about the user's accounts, once each record's account is known: where feeds served
// posts, what the accounts had done to them, relationships, actions, browsing, engagement, analytics and trends.
import type { BrowsingRecord } from "@envoyos/tide-domain/capture/Capture"
import type { AccountId, CaptureId } from "@envoyos/tide-domain/Ids"
import type { XPost } from "@envoyos/tide-domain/x/XPost"
import { actionOf } from "@envoyos/tide-x/Actions"
import { audienceOf, dailyEngagementOf, postMetricsOf, videoMetricsOf } from "@envoyos/tide-x/Analytics"
import { type BrowsingMoment, clickOf, isNotInterested, sessionsOf, watchesOf } from "@envoyos/tide-x/Browsing"
import { restUsersOf, trendsOf } from "@envoyos/tide-x/Context"
import { notificationsOf } from "@envoyos/tide-x/Notifications"
import type { ParseFailure } from "@envoyos/tide-x/Responses"
import { groupBy } from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
import type { ActivityRows } from "../activity/Activity.ts"
import type { AnalyticsRows } from "../analytics/Analytics.ts"
import type { EngagementRows } from "../engagement/Engagement.ts"
import type { RecommendationSeen, RelationshipSeen } from "../people/People.ts"
import type { PostStateSeen, ServedPost } from "../posts/Posts.ts"
import type { ReadCapture } from "./Readings.ts"

type UiRecord = Extract<BrowsingRecord, { readonly kind: "ui" }>

const at = (millis: number) => DateTime.makeUnsafe(millis)

/**
 * One of the user's accounts as reading a capture needs it: its id, its X id, whether verified.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface KnownAccount {
  readonly id: AccountId
  readonly xUserId: string | null
  readonly verified: boolean
}

/**
 * Every row a capture gives about the user's accounts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccountRows {
  readonly served: ReadonlyArray<ServedPost>
  readonly states: ReadonlyArray<PostStateSeen>
  readonly relationships: ReadonlyArray<RelationshipSeen>
  readonly recommendations: ReadonlyArray<RecommendationSeen>
  readonly activity: ActivityRows
  readonly engagement: EngagementRows
  readonly analytics: AnalyticsRows
  readonly trends: ReadonlyArray<{
    readonly accountId: AccountId
    readonly captureId: CaptureId
    readonly name: string
    readonly context: string | null
    readonly promoted: boolean
    readonly position: number
    readonly at: DateTime.Utc
  }>
  /** The user's own verified accounts' posts with photos or videos: their images are copied to object storage. */
  readonly ownMedia: ReadonlyArray<XPost>
  /** Every post of the user's own verified accounts: matched to the suggestions they came from. */
  readonly own: ReadonlyArray<XPost>
  /** What threw while its rows were read, by operation: the response's other rows are left out, the rest kept. */
  readonly failures: ReadonlyArray<{ readonly operation: string; readonly failure: ParseFailure }>
}

const ENGAGING = new Set(["like", "repost", "bookmark", "reply", "quote", "share", "follow"])

/**
 * The rows a read capture gives about the user's accounts: `accountOf` names the account signed in for each record's X
 * account (a record of an X account the user hasn't added gives none), `accounts` are all the user's accounts (for who
 * replied to, quoted or mentioned them, wherever the capture saw it).
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const accountRows = (
  read: ReadCapture,
  captureId: CaptureId,
  accountOf: ReadonlyMap<string, AccountId>,
  accounts: ReadonlyArray<KnownAccount>
): AccountRows => {
  const accountFor = (viewerId: string | null) => viewerId === null ? undefined : accountOf.get(viewerId)
  const rows: {
    -readonly [K in keyof AccountRows]: AccountRows[K] extends ReadonlyArray<infer A> ? Array<A>
      : { -readonly [L in keyof AccountRows[K]]: AccountRows[K][L] extends ReadonlyArray<infer B> ? Array<B> : never }
  } = {
    served: [],
    states: [],
    relationships: [],
    recommendations: [],
    activity: { actions: [], clicks: [], views: [], watches: [], searches: [], sessions: [] },
    engagement: { notifications: [], interactions: [] },
    analytics: { posts: [], daily: [], hourly: [], breakdown: [], video: [] },
    trends: [],
    ownMedia: [],
    own: [],
    failures: []
  }
  const moments: Array<BrowsingMoment> = []

  for (const { at: seenAt, body, index, parsed, record } of read.responses) {
    moments.push({ viewerId: record.viewerId, at: record.capturedAt })
    const accountId = accountFor(record.viewerId)
    if (accountId === undefined) continue
    const threw = Result.try(() => {
      if (parsed !== null) {
        for (const entry of parsed.entries) {
          rows.served.push({ accountId, captureId, record: index, surface: parsed.surface, entry, servedAt: seenAt })
        }
        for (const { post, state } of parsed.posts) {
          // A post the response didn't say the account's state of (a quoted one, an analytics page's) changes none.
          if (state !== null) rows.states.push({ accountId, xPostId: post.id, state, seenAt })
        }
        for (const { relationship, user } of parsed.users) {
          if (relationship !== null) rows.relationships.push({ accountId, xUserId: user.id, relationship, seenAt })
        }
        if (record.operation === "SidebarUserRecommendations") {
          for (const { user } of parsed.users) {
            rows.recommendations.push({ accountId, captureId, xUserId: user.id, at: seenAt })
          }
        }
      }

      const action = actionOf({ ...record, body })
      if (action !== undefined) {
        rows.activity.actions.push({
          accountId,
          captureId,
          record: index,
          kind: action.kind,
          xPostId: action.postId,
          xUserId: action.personId,
          text: action.text,
          madePostId: action.created?.post.id ?? null,
          at: seenAt
        })
        if (action.person?.relationship) {
          rows.relationships.push({
            accountId,
            xUserId: action.person.user.id,
            relationship: action.person.relationship,
            seenAt
          })
        }
        if (ENGAGING.has(action.kind)) {
          moments.push({
            viewerId: record.viewerId,
            at: record.capturedAt,
            engaged: action.postId ?? action.personId ?? action.kind
          })
        }
      }

      if (record.operation === "SearchTimeline") {
        const query = record.variables?.["rawQuery"]
        const product = record.variables?.["product"]
        if (typeof query === "string") {
          rows.activity.searches.push({
            accountId,
            captureId,
            record: index,
            query,
            product: typeof product === "string" ? product : null,
            at: seenAt
          })
        }
      }

      if (record.operation === "NotificationsTimeline") {
        for (const notification of notificationsOf(body)) {
          rows.engagement.notifications.push({
            accountId,
            xNotificationId: notification.id,
            kind: notification.kind,
            icon: notification.icon,
            message: notification.message,
            url: notification.url,
            at: notification.at,
            actorIds: [...notification.actorIds],
            postIds: [...notification.postIds],
            seenAt
          })
          const kind = { like: "liked", repost: "reposted", follow: "followed" }[notification.kind as string]
          if (kind === undefined) continue
          for (const actor of notification.actorIds) {
            for (const xPostId of kind === "followed" ? [""] : notification.postIds) {
              rows.engagement.interactions.push({ accountId, xUserId: actor, kind, xPostId, at: notification.at })
            }
          }
        }
      }

      if (record.operation.startsWith("/1.1/")) {
        for (const { relationship, user } of restUsersOf(body)) {
          if (relationship !== null) rows.relationships.push({ accountId, xUserId: user.id, relationship, seenAt })
          if (record.operation === "/1.1/users/recommendations.json") {
            rows.recommendations.push({ accountId, captureId, xUserId: user.id, at: seenAt })
          }
        }
      }

      if (record.operation === "ExploreSidebar" || record.operation === "ExplorePage") {
        for (const trend of trendsOf(body)) rows.trends.push({ accountId, captureId, ...trend, at: seenAt })
      }

      // Analytics are the signed-in account's own.
      if (record.operation === "contentPageQuery") {
        for (const { metrics, postId } of postMetricsOf(body)) {
          rows.analytics.posts.push({ accountId, xPostId: postId, capturedAt: seenAt, metrics })
        }
      }
      if (record.operation === "accountOverviewDailyQuery") {
        for (const point of dailyEngagementOf(body)) {
          rows.analytics.daily.push({
            accountId,
            day: point.at,
            metric: point.metric,
            verified: point.verified,
            count: point.count,
            reportedAt: seenAt
          })
        }
      }
      if (record.operation === "audienceOverviewDataQuery") {
        const audience = audienceOf(body)
        for (const point of audience.hourly) {
          rows.analytics.hourly.push({
            accountId,
            hour: point.at,
            metric: point.metric,
            count: point.count,
            reportedAt: seenAt
          })
        }
        // One row per day, part of the audience and metric: X splits each across the other parts, summed here.
        const sums = new Map<
          string,
          { day: DateTime.Utc; dimension: string; value: string; metric: string; count: number }
        >()
        for (const point of audience.breakdown) {
          const key = `${point.at.epochMilliseconds}:${point.dimension}:${point.value}:${point.metric}`
          const sum = sums.get(key) ??
            { day: point.at, dimension: point.dimension, value: point.value, metric: point.metric, count: 0 }
          sum.count += point.count
          sums.set(key, sum)
        }
        for (const sum of sums.values()) rows.analytics.breakdown.push({ accountId, ...sum, reportedAt: seenAt })
      }
      if (record.operation === "mediaMetricsQuery") {
        for (const point of videoMetricsOf(body)) {
          rows.analytics.video.push({
            accountId,
            day: point.at,
            metric: point.metric,
            count: point.count,
            reportedAt: seenAt
          })
        }
      }
    })
    if (Result.isFailure(threw)) {
      rows.failures.push({
        operation: record.operation,
        failure: { path: "", message: `reading its rows threw: ${String(threw.failure)}`.slice(0, 300) }
      })
    }
  }

  // What was on screen and done in the interface.
  const ui: Array<{ readonly index: number; readonly record: UiRecord }> = []
  for (const { index, record } of read.browsing) {
    moments.push({
      viewerId: record.viewerId,
      at: record.capturedAt,
      ...(record.kind === "nav" ? { page: true } : {})
    })
    const accountId = accountFor(record.viewerId)
    if (accountId === undefined) continue
    if (record.kind === "seen") {
      for (const post of record.posts) {
        rows.activity.views.push({
          accountId,
          captureId,
          record: index,
          xPostId: post.postId,
          dwellMs: post.dwellMs,
          pageUrl: post.pageUrl ?? null,
          at: at(post.at)
        })
        moments.push({ viewerId: record.viewerId, at: post.at, read: post.postId })
      }
    }
    if (record.kind === "ui") {
      ui.push({ index, record })
      if (isNotInterested(record) && record.post !== undefined) {
        rows.activity.actions.push({
          accountId,
          captureId,
          record: index,
          kind: "notInterested",
          xPostId: record.post.id,
          xUserId: null,
          text: null,
          madePostId: null,
          at: at(record.at ?? record.capturedAt)
        })
        continue
      }
      const click = clickOf(record)
      if (click !== undefined) {
        rows.activity.clicks.push({
          accountId,
          captureId,
          record: index,
          kind: click.kind,
          xPostId: click.postId,
          handle: click.handle,
          href: click.href,
          label: click.label,
          at: at(record.at ?? record.capturedAt)
        })
      }
    }
  }
  for (const [viewerId, records] of Object.entries(groupBy(ui, ({ record }) => record.viewerId ?? ""))) {
    const accountId = accountFor(viewerId === "" ? null : viewerId)
    if (accountId === undefined || records === undefined) continue
    const lastAt = Math.max(...records.map(({ record }) => record.capturedAt))
    for (const watch of watchesOf(records.map(({ record }) => record))) {
      rows.activity.watches.push({
        accountId,
        captureId,
        xPostId: watch.postId,
        plays: watch.plays,
        furthestS: watch.furthestS,
        durationS: watch.durationS,
        ended: watch.ended,
        at: at(lastAt)
      })
    }
  }
  for (const session of sessionsOf(moments)) {
    const accountId = accountFor(session.viewerId)
    if (accountId === undefined) continue
    rows.activity.sessions.push({
      accountId,
      captureId,
      startedAt: at(session.start),
      endedAt: at(session.end),
      pages: session.pages,
      read: session.read.length,
      engaged: session.engaged.length
    })
  }

  // Who replied to, quoted or mentioned the user's accounts, wherever the capture saw their posts.
  const authorOf = new Map(read.posts.map(({ post }) => [post.id, post.authorId as string]))
  for (const { post } of read.posts) {
    for (const account of accounts) {
      if (account.xUserId === null || post.authorId === account.xUserId) continue
      const interaction = (kind: string, xPostId: string) =>
        rows.engagement.interactions.push({
          accountId: account.id,
          xUserId: post.authorId,
          kind,
          xPostId,
          at: post.createdAt
        })
      if (post.replyTo?.userId === account.xUserId) interaction("replied", post.replyTo.postId)
      if (post.quoteOf !== null && authorOf.get(post.quoteOf) === account.xUserId) interaction("quoted", post.quoteOf)
      if (
        post.replyTo?.userId !== account.xUserId &&
        post.entities.mentions.some((mention) => mention.xUserId === account.xUserId)
      ) {
        interaction("mentioned", post.id)
      }
    }
  }

  // The user's own posts' images, from their verified accounts.
  const verified = new Set(
    accounts.flatMap((account) => account.verified && account.xUserId !== null ? [account.xUserId] : [])
  )
  const own = new Map<string, XPost>()
  for (const { post } of read.posts) {
    if (verified.has(post.authorId)) own.set(post.id, post)
  }
  rows.own = [...own.values()]
  rows.ownMedia = rows.own.filter((post) => post.media.length > 0)

  return rows
}
