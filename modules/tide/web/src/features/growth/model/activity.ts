import type { Growth } from "@envoyos/tide-domain/results/Results"

const DAY = 86_400_000
export const METRICS = {
  Displayed: "Impressions",
  Fav: "Likes",
  Reply: "Replies",
  Retweet: "Reposts",
  Bookmark: "Bookmarks",
  Share: "Shares",
  Follow: "New follows",
  Unfollow: "Unfollows",
  ProfilePic: "Profile clicks",
  QuoteTweet: "Quotes",
  TweetCreate: "Posts created",
  ReplyCreate: "Replies sent",
  VideoView: "Video views",
  PlaybackStart: "Video starts",
  PlaybackComplete: "Completions"
} as const

export type ActivityMetric = keyof typeof METRICS

// X's daily series uses UTC dates. A missing day must stay distinct from a reported zero.
export function activityOf(accounts: ReadonlyArray<Growth>, days: number, now: number) {
  const first = Math.floor(now / DAY) * DAY - (days - 1) * DAY
  const rows = Array.from({ length: days }, (_, index) => ({
    day: first + index * DAY,
    coverage: new Map<string, number>(),
    accountCount: accounts.length,
    metrics: new Map<string, number>()
  }))
  for (const account of accounts) {
    for (const point of account.daily ?? []) {
      const row = rows[Math.floor((point.day.epochMilliseconds - first) / DAY)]
      if (!row) continue
      for (const [name, value] of Object.entries(point.metrics)) {
        row.coverage.set(name, (row.coverage.get(name) ?? 0) + 1)
        row.metrics.set(name, (row.metrics.get(name) ?? 0) + value)
      }
    }
  }
  return rows
}
