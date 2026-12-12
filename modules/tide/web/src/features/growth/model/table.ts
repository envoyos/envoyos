// The results table: one row per post of the account, with its impressions now and at the 24 and 72 hour checkpoints,
// how many engaged, and the suggestion it was posted from.
import type { XPostId } from "@envoyos/tide-domain/Ids"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import type { AnalyticsPoint, PostResult } from "@envoyos/tide-domain/results/Results"
import type { SuggestionKind } from "@envoyos/tide-domain/suggestions/Kinds"
import type { Suggestion } from "@envoyos/tide-domain/suggestions/Suggestion"
import { unescapeText } from "@envoyos/tide-domain/x/XPost"

/** X's analytics names for the figures tide shows. */
export const METRIC = {
  engagements: "Engagements",
  profileVisits: "ProfileVisits",
  follows: "Follows",
  linkClicks: "UrlClicks",
  likes: "Likes",
  replies: "Replies",
  reposts: "Retweets",
  bookmarks: "Bookmark"
} as const

export type Metric = keyof typeof METRIC

/** A figure of an analytics point; `null` without a point, 0 when X left it out. */
export const metricOf = (point: AnalyticsPoint | null | undefined, metric: Metric | "impressions"): number | null => {
  if (point === null || point === undefined) return null
  return metric === "impressions" ? point.impressions : point.metrics[METRIC[metric]] ?? 0
}

/** Engagements over impressions, 0 to 1; `null` before any impression. */
export const rateOf = (point: AnalyticsPoint | null | undefined): number | null => {
  if (point === null || point === undefined || point.impressions === 0) return null
  return (point.metrics[METRIC.engagements] ?? 0) / point.impressions
}

export interface PostRow {
  readonly id: XPostId
  readonly card: PostCard
  /** Epoch milliseconds. */
  readonly postedAt: number
  /** The post's text as it shows, for the table's search. */
  readonly text: string
  readonly interactions: Readonly<Record<"likes" | "replies" | "reposts" | "bookmarks", number>>
  readonly impressions: number | null
  readonly after24h: number | null
  readonly after72h: number | null
  readonly engagements: number | null
  readonly rate: number | null
  /** The suggestion it was posted from, when one was matched to it. */
  readonly source: { readonly kind: SuggestionKind; readonly edited: boolean } | null
}

/** The table's rows, in the order the posts came: each with its checkpoints and the suggestion matched to it. */
export const rowsOf = (
  results: ReadonlyArray<PostResult>,
  suggestions: ReadonlyArray<Pick<Suggestion, "postedPostId" | "kind" | "match">>
): ReadonlyArray<PostRow> => {
  const sources = new Map(
    suggestions.flatMap((suggestion) =>
      suggestion.postedPostId === null ? [] : [[suggestion.postedPostId as string, suggestion] as const]
    )
  )
  return results.map(({ after24h, after72h, card, latest }) => {
    const { post } = card
    const source = sources.get(post.id)
    return {
      id: post.id,
      card,
      postedAt: post.createdAt.epochMilliseconds,
      text: unescapeText(Array.from(post.text).slice(post.displayRange[0], post.displayRange[1]).join("")),
      interactions: {
        likes: metricOf(latest, "likes") ?? post.counts.likes,
        replies: metricOf(latest, "replies") ?? post.counts.replies,
        reposts: metricOf(latest, "reposts") ?? post.counts.reposts,
        bookmarks: metricOf(latest, "bookmarks") ?? post.counts.bookmarks
      },
      impressions: latest?.impressions ?? post.counts.views,
      after24h: after24h?.impressions ?? null,
      after72h: after72h?.impressions ?? null,
      engagements: metricOf(latest, "engagements"),
      rate: rateOf(latest),
      source: source === undefined ? null : { kind: source.kind, edited: source.match?.similarity !== 1 }
    }
  })
}
