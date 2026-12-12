import { assert, describe, it } from "@effect/vitest"
import { audienceOf, dailyEngagementOf, postMetricsOf, videoMetricsOf } from "@envoyos/tide-x/Analytics"
import * as DateTime from "effect/DateTime"
import { responseFixture } from "../utils/Fixtures.ts"

describe("postMetricsOf", () => {
  it("a real response: every post, each metric, those X leaves empty as 0", () => {
    const metrics = postMetricsOf(responseFixture("contentPageQuery"))

    assert.strictEqual(metrics.length, 17)
    assert.deepStrictEqual(metrics.find((post) => post.postId === "2130554587727958269"), {
      postId: "2130554587727958269",
      metrics: {
        Impressions: 11,
        Likes: 1,
        Engagements: 1,
        Bookmark: 0,
        Share: 0,
        Follows: 0,
        Replies: 0,
        Retweets: 0,
        ProfileVisits: 0,
        DetailExpands: 0,
        UrlClicks: 0,
        HashtagClicks: 0,
        PermalinkClicks: 0,
        MediaViews: 0,
        VideoViews: 0
      }
    } as never)
  })
})

describe("dailyEngagementOf", () => {
  it("a real response: each day's count by type and by verified or not", () => {
    const points = dailyEngagementOf(responseFixture("accountOverviewDailyQuery"))

    assert.strictEqual(points.length, 55)
    assert.deepStrictEqual(points[0], {
      at: DateTime.makeUnsafe("2026-12-03T00:00:00.000Z"),
      metric: "Fav",
      count: 1,
      verified: false
    })
  })
})

describe("audienceOf", () => {
  it("a real response: the hourly series and the breakdowns by country and by age, gender, app and network", () => {
    const audience = audienceOf(responseFixture("audienceOverviewDataQuery"))

    assert.deepStrictEqual([audience.hourly.length, audience.breakdown.length], [75, 718])
    assert.deepStrictEqual(audience.breakdown[0], {
      at: DateTime.makeUnsafe("2026-12-03T00:00:00.000Z"),
      metric: "ProfilePic",
      count: 2,
      dimension: "country",
      value: "FR"
    })
    assert.deepStrictEqual(
      [...new Set(audience.breakdown.map((point) => point.dimension))],
      ["country", "age", "gender", "network", "app"]
    )
  })
})

describe("videoMetricsOf", () => {
  it("a real response: each day's playback by metric", () => {
    const points = videoMetricsOf(responseFixture("mediaMetricsQuery"))

    assert.strictEqual(points.length, 98)
    assert.deepStrictEqual(points[0], {
      at: DateTime.makeUnsafe("2026-11-26T00:00:00.000Z"),
      metric: "Playback25",
      count: 0
    })
  })
})

describe("a response that isn't analytics", () => {
  it("reads as nothing", () => {
    assert.deepStrictEqual(
      [postMetricsOf({}), dailyEngagementOf({}), audienceOf({}), videoMetricsOf({})],
      [[], [], { hourly: [], breakdown: [] }, []]
    )
  })
})
