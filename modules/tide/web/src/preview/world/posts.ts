// How the made-up world keeps a captured post: the card X showed, which accounts saw it and where, and, for an
// account's own post, its analytics. `makePost` writes a post as X's parser would read it: entities found in its text,
// a reply's leading mention left out of what shows.
import type { AccountId, XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { MetricSnapshot, PostCard } from "@envoyos/tide-domain/library/PostCard"
import { AnalyticsPoint } from "@envoyos/tide-domain/results/Results"
import type { Surface } from "@envoyos/tide-domain/x/Surface"
import { type XCard, type XCounts, type XEntities, type XMedia, type XPoll, XPost } from "@envoyos/tide-domain/x/XPost"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import * as DateTime from "effect/DateTime"

export interface PostRecord {
  readonly card: PostCard
  /** The accounts that saw it, and where they last did. */
  readonly seenBy: ReadonlyArray<AccountId>
  readonly surface: Surface
  readonly seenAt: number
  /** The account that posted it, when it is one of the person's own. */
  readonly own: AccountId | null
  /** Its counts as captured over time, oldest first. */
  readonly metrics: ReadonlyArray<MetricSnapshot>
  /** X's analytics for an own post, oldest first. */
  readonly analytics: ReadonlyArray<AnalyticsPoint>
  /** Whether it is about its account's pillars. */
  readonly onTopic: boolean
}

export interface PostSpec {
  readonly id: XPostId
  readonly author: XUser
  readonly text: string
  readonly at: number
  readonly counts: XCounts
  readonly media?: ReadonlyArray<XMedia>
  readonly card?: XCard
  readonly poll?: XPoll
  readonly quoted?: PostCard
  readonly replyTo?: { readonly postId: XPostId; readonly userId: XUserId; readonly handle: string }
  readonly isLong?: boolean
}

// Code points, as X counts entity indices.
const indexOf = (text: string, at: number) => Array.from(text.slice(0, at)).length

const entitiesOf = (text: string): XEntities => ({
  urls: [...text.matchAll(/https:\/\/t\.co\/(\w+)/g)].map((match) => {
    const from = indexOf(text, match.index)
    return {
      url: match[0],
      expandedUrl: `https://example.com/${match[1]}`,
      displayUrl: `example.com/${match[1]}`,
      indices: [from, from + Array.from(match[0]).length] as const
    }
  }),
  mentions: [...text.matchAll(/@(\w{1,15})/g)].map((match) => {
    const from = indexOf(text, match.index)
    return { handle: match[1]!, xUserId: null, indices: [from, from + match[0].length] as const }
  }),
  hashtags: [...text.matchAll(/#(\w+)/g)].map((match) => {
    const from = indexOf(text, match.index)
    return { text: match[1]!, indices: [from, from + match[0].length] as const }
  }),
  cashtags: []
})

/** A post as X's parser reads it, with its author and the post it quotes. */
export const makePost = (spec: PostSpec): PostCard => {
  const text = spec.replyTo === undefined ? spec.text : `@${spec.replyTo.handle} ${spec.text}`
  const hidden = spec.replyTo === undefined ? 0 : spec.replyTo.handle.length + 2
  return new PostCard({
    post: new XPost({
      id: spec.id,
      authorId: spec.author.id,
      text,
      displayRange: [hidden, Array.from(text).length],
      entities: entitiesOf(text),
      lang: "en",
      createdAt: DateTime.makeUnsafe(spec.at),
      conversationId: spec.replyTo?.postId ?? spec.id,
      replyTo: spec.replyTo ?? null,
      quoteOf: spec.quoted?.post.id ?? null,
      repostOf: null,
      isLong: spec.isLong ?? false,
      media: spec.media ?? [],
      card: spec.card ?? null,
      poll: spec.poll ?? null,
      article: null,
      counts: spec.counts,
      editIds: [],
      communityNote: null,
      sensitive: false
    }),
    author: spec.author,
    quoted: spec.quoted === undefined ? null : { post: spec.quoted.post, author: spec.quoted.author }
  })
}

/** Counts that grow with `reach`, in the proportions X posts usually have. */
export const countsOf = (reach: number): XCounts => ({
  views: reach,
  likes: Math.round(reach * 0.021),
  replies: Math.round(reach * 0.0024),
  reposts: Math.round(reach * 0.0031),
  quotes: Math.round(reach * 0.0004),
  bookmarks: Math.round(reach * 0.0052)
})

const HOUR = 3_600_000

/** A post's counts captured several times since it was posted, growing to its counts now. */
export const metricsOf = (post: XPost, now: number): ReadonlyArray<MetricSnapshot> => {
  const posted = post.createdAt.epochMilliseconds
  const span = Math.max(HOUR, now - posted)
  return [0.05, 0.15, 0.35, 0.5, 0.7, 0.85, 1].map((share) => {
    const scale = (value: number) => Math.round(value * Math.sqrt(share))
    return new MetricSnapshot({
      at: DateTime.makeUnsafe(posted + span * share),
      views: post.counts.views === null ? null : scale(post.counts.views),
      likes: scale(post.counts.likes),
      replies: scale(post.counts.replies),
      reposts: scale(post.counts.reposts),
      quotes: scale(post.counts.quotes),
      bookmarks: scale(post.counts.bookmarks)
    })
  })
}

/**
 * X's analytics for an own post, under X's own names (`Engagements`, `ProfileVisits`, …): captured an hour in, then at
 * 3, 6, 12, 24, 36, 48 and 72 hours, at five days, and now, whichever have passed. Most of a post's reach comes in its
 * first day, so impressions climb fast and then flatten.
 */
export const analyticsOf = (post: XPost, now: number): ReadonlyArray<AnalyticsPoint> => {
  const posted = post.createdAt.epochMilliseconds
  const views = post.counts.views ?? 0
  const age = now - posted
  const rate = 0.022 + (Number(post.id.slice(-2)) % 7) * 0.003
  return [...[1, 3, 6, 12, 24, 36, 48, 72, 120].map((hours) => hours * HOUR).filter((after) => after < age), age]
    .map((after) => {
      const share = 1 - Math.exp(-after / (14 * HOUR))
      const impressions = Math.round(views * share)
      const scaled = (value: number) => Math.round(value * share)
      return new AnalyticsPoint({
        at: DateTime.makeUnsafe(posted + after),
        impressions,
        metrics: {
          Impressions: impressions,
          Engagements: Math.round(impressions * rate),
          Likes: scaled(post.counts.likes),
          Replies: scaled(post.counts.replies),
          Retweets: scaled(post.counts.reposts),
          Bookmark: scaled(post.counts.bookmarks),
          ProfileVisits: Math.round(impressions * 0.006),
          Follows: Math.round(impressions * 0.0011),
          UrlClicks: post.card === null ? 0 : Math.round(impressions * 0.009)
        }
      })
    })
}

/** The analytics point nearest after `hours` from posting, if X had measured it by then. */
export const pointAfter = (
  analytics: ReadonlyArray<AnalyticsPoint>,
  posted: number,
  hours: number
): AnalyticsPoint | null => analytics.find((point) => point.at.epochMilliseconds >= posted + hours * HOUR) ?? null
