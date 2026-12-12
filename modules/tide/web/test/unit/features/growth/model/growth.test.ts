import { assert, describe, it } from "@effect/vitest"
import { XPostId } from "@envoyos/tide-domain/Ids"
import { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { AnalyticsPoint, Audience, Growth, PostResult } from "@envoyos/tide-domain/results/Results"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import * as DateTime from "effect/DateTime"
import { activityOf } from "../../../../../src/features/growth/model/activity.ts"
import {
  audienceWeek,
  followersSeries,
  followersStat,
  postStats,
  topPosts
} from "../../../../../src/features/growth/model/growth.ts"
import { SAMPLE_POST } from "../../../../../src/lib/samples.ts"

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 10, 12)
const TODAY = Date.UTC(2026, 11, 10)

const growthOf = (counts: ReadonlyArray<readonly [number, number]>) =>
  new Growth({
    followers: counts.map(([daysAgo, followers]) => ({ day: DateTime.makeUnsafe(TODAY - daysAgo * DAY), followers })),
    markers: []
  })

const resultOf = (id: string, daysAgo: number, impressions: number, metrics: Record<string, number>) =>
  new PostResult({
    card: new PostCard({
      ...SAMPLE_POST,
      post: new XPost({
        ...SAMPLE_POST.post,
        id: XPostId.make(id),
        text: `Post ${id}`,
        displayRange: [0, `Post ${id}`.length],
        createdAt: DateTime.makeUnsafe(NOW - daysAgo * DAY)
      })
    }),
    latest: new AnalyticsPoint({ at: DateTime.makeUnsafe(NOW), impressions, metrics }),
    after24h: null,
    after72h: null
  })

describe("activityOf", () => {
  it("sums accounts by UTC date and distinguishes missing reports from zero", () => {
    const day = DateTime.makeUnsafe(TODAY)
    const rows = activityOf(
      [
        new Growth({ followers: [], markers: [], daily: [{ day, metrics: { Displayed: 20, Reply: 0 } }] }),
        new Growth({ followers: [], markers: [], daily: [{ day, metrics: { Displayed: 5 } }] })
      ],
      2,
      NOW
    )
    assert.deepStrictEqual(
      rows.map((row) => [row.metrics.get("Displayed"), row.metrics.get("Reply"), row.coverage.get("Reply")]),
      [[undefined, undefined, undefined], [25, 0, 1]]
    )
  })
})

describe("followersSeries", () => {
  it("two accounts: summed on the days both have a count, within the range", () => {
    const series = followersSeries(
      [growthOf([[3, 100], [2, 110], [1, 120], [0, 130]]), growthOf([[1, 10], [0, 12]])],
      7
    )
    assert.deepStrictEqual(series, [{ day: TODAY - DAY, value: 130 }, { day: TODAY, value: 142 }])
  })

  it("range shorter than the counts: only its last days", () => {
    const series = followersSeries([growthOf([[3, 100], [2, 110], [1, 120], [0, 130]])], 2)
    assert.deepStrictEqual(series, [{ day: TODAY - DAY, value: 120 }, { day: TODAY, value: 130 }])
  })

  it("no accounts: empty", () => {
    assert.deepStrictEqual(followersSeries([], 7), [])
  })
})

describe("followersStat", () => {
  it("a rise: the latest count and its change over the range", () => {
    const points = [{ day: TODAY - DAY, value: 200 }, { day: TODAY, value: 250 }]
    assert.deepStrictEqual(followersStat(points), { value: 250, change: 0.25, points })
  })

  it("one day: the count, no change", () => {
    const points = [{ day: TODAY, value: 250 }]
    assert.deepStrictEqual(followersStat(points), { value: 250, change: null, points })
  })

  it("no days: none", () => {
    assert.strictEqual(followersStat([]), null)
  })
})

describe("postStats", () => {
  const results = [
    resultOf("1", 0.5, 1_000, { Engagements: 50, ProfileVisits: 4 }),
    resultOf("2", 1.5, 3_000, { Engagements: 90, ProfileVisits: 6 }),
    resultOf("3", 3, 2_000, { Engagements: 40, ProfileVisits: 2 })
  ]

  it("a 2 day range, read in full: sums of the range's posts, change against the 2 days before", () => {
    const stats = postStats(results, 2, NOW, true)
    assert.deepStrictEqual(
      [stats.impressions.value, stats.engagements.value, stats.profileVisits.value, stats.posts.value],
      [4_000, 140, 10, 2]
    )
    assert.deepStrictEqual(
      [stats.impressions.change, stats.engagements.change, stats.profileVisits.change, stats.posts.change],
      [1, 2.5, 4, 1]
    )
  })

  it("a 2 day range: the sparkline's days, a post counted on the day it went out", () => {
    assert.deepStrictEqual(postStats(results, 2, NOW, true).impressions.points, [
      { day: TODAY - 2 * DAY, value: 0 },
      { day: TODAY - DAY, value: 3_000 },
      { day: TODAY, value: 1_000 }
    ])
  })

  it("the range before not read in full: no change", () => {
    assert.strictEqual(postStats(results, 2, NOW, false).impressions.change, null)
  })

  it("nothing in the range before: no change", () => {
    assert.strictEqual(postStats(results, 7, NOW, true).impressions.change, null)
  })
})

describe("topPosts", () => {
  it("the range's posts, furthest reach first, with their counts and engagement rate", () => {
    const results = [
      resultOf("1", 0.5, 1_000, { Engagements: 50, Likes: 20, Replies: 3, Retweets: 2 }),
      resultOf("2", 1.5, 3_000, { Engagements: 90, Likes: 60, Replies: 9, Retweets: 5 }),
      resultOf("3", 9, 9_000, { Engagements: 10 })
    ]
    assert.deepStrictEqual(
      topPosts(results, 7, NOW, 10).map(({ id, text, impressions, likes, replies, reposts, rate }) => ({
        id,
        text,
        impressions,
        likes,
        replies,
        reposts,
        rate
      })),
      [
        { id: XPostId.make("2"), text: "Post 2", impressions: 3_000, likes: 60, replies: 9, reposts: 5, rate: 0.03 },
        { id: XPostId.make("1"), text: "Post 1", impressions: 1_000, likes: 20, replies: 3, reposts: 2, rate: 0.05 }
      ]
    )
  })
})

describe("audienceWeek", () => {
  it("two audiences: each as a share of its own busiest hour, averaged, the best hours picked", () => {
    const audience = (slots: ReadonlyArray<readonly [number, number, number]>) =>
      new Audience({
        timeZone: "UTC",
        heatmap: slots.map(([weekday, hour, activity]) => ({ weekday, hour, activity })),
        bestTimes: [],
        breakdown: []
      })
    const week = audienceWeek([audience([[1, 9, 100], [1, 20, 50]]), audience([[1, 9, 2], [1, 20, 4]])])
    assert.deepStrictEqual(week, {
      slots: [{ weekday: 1, hour: 9, activity: 0.75 }, { weekday: 1, hour: 20, activity: 0.75 }],
      best: [{ weekday: 1, hour: 9, activity: 0.75 }, { weekday: 1, hour: 20, activity: 0.75 }]
    })
  })

  it("no analytics: an empty week", () => {
    assert.deepStrictEqual(audienceWeek([]), { slots: [], best: [] })
  })
})
