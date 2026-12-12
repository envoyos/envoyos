import { assert, describe, it } from "@effect/vitest"
import { XPostId } from "@envoyos/tide-domain/Ids"
import { AnalyticsPoint, PostResult } from "@envoyos/tide-domain/results/Results"
import * as DateTime from "effect/DateTime"
import { metricOf, rateOf, rowsOf } from "../../../../../src/features/growth/model/table.ts"
import { SAMPLE_POST } from "../../../../../src/lib/samples.ts"

const point = new AnalyticsPoint({
  at: DateTime.makeUnsafe(0),
  impressions: 2_000,
  metrics: { Engagements: 50, Follows: 3, Likes: 21, Retweets: 2 }
})

describe("metricOf", () => {
  it.each(
    [
      ["impressions", 2_000],
      ["engagements", 50],
      ["follows", 3],
      ["profileVisits", 0]
    ] as const
  )("%s: %s", (metric, expected) => {
    assert.strictEqual(metricOf(point, metric), expected)
  })

  it("no point: null", () => {
    assert.strictEqual(metricOf(null, "impressions"), null)
  })
})

describe("rateOf", () => {
  it("engagements over impressions", () => {
    assert.strictEqual(rateOf(point), 0.025)
  })

  it("no impressions yet: null", () => {
    assert.strictEqual(rateOf(new AnalyticsPoint({ at: DateTime.makeUnsafe(0), impressions: 0, metrics: {} })), null)
  })
})

describe("rowsOf", () => {
  it("a post with checkpoints, matched to the suggestion it came from", () => {
    const result = new PostResult({ card: SAMPLE_POST, latest: point, after24h: point, after72h: null })
    const rows = rowsOf(
      [result],
      [{
        postedPostId: XPostId.make("2000"),
        kind: "post",
        match: { by: "text", similarity: 0.9, confidence: "sure" }
      }]
    )
    assert.deepStrictEqual(rows.map(({ card: _, ...row }) => row), [{
      id: XPostId.make("2000"),
      postedAt: 0,
      text: SAMPLE_POST.post.text.slice(0, 102),
      impressions: 2_000,
      interactions: { likes: 21, reposts: 2, replies: 0, bookmarks: 0 },
      after24h: 2_000,
      after72h: null,
      engagements: 50,
      rate: 0.025,
      source: { kind: "post", edited: true }
    }])
  })

  it("a post with no analytics: its views stand in, nothing else known", () => {
    const result = new PostResult({ card: SAMPLE_POST, latest: null, after24h: null, after72h: null })
    const [row] = rowsOf([result], [])
    assert.deepStrictEqual(
      [row?.impressions, row?.engagements, row?.rate, row?.source],
      [1_000, null, null, null]
    )
  })
})
