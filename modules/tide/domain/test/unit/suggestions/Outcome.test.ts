import { assert, describe, it } from "@effect/vitest"
import { mediansOf, type Metrics, relativeOf, stageOf } from "@envoyos/tide-domain/suggestions/Outcome"
import * as DateTime from "effect/DateTime"

const ZERO: Metrics = {
  impressions: 0,
  engagements: 0,
  likes: 0,
  replies: 0,
  reposts: 0,
  quotes: 0,
  bookmarks: 0,
  profileVisits: 0,
  follows: 0
}

describe("stageOf", () => {
  const posted = DateTime.makeUnsafe("2026-12-01T00:00:00Z")

  it.each([
    ["23 hours on: none", "2026-12-01T23:00:00Z", "none"],
    ["exactly 24 hours on: h24", "2026-12-02T00:00:00Z", "h24"],
    ["71 hours on: h24", "2026-12-03T23:00:00Z", "h24"],
    ["exactly 72 hours on: h72", "2026-12-04T00:00:00Z", "h72"]
  ])("%s", (_name, captured, expected) => {
    assert.strictEqual(stageOf(posted, DateTime.makeUnsafe(captured)), expected)
  })
})

describe("relativeOf", () => {
  it.each<[string, Metrics, ReadonlyArray<Metrics>, ReturnType<typeof relativeOf>]>([
    [
      "1,800 impressions and 90 engagements against medians of 1,000 and 25: 1.8 and twice the rate",
      { ...ZERO, impressions: 1800, engagements: 90, follows: 3 },
      [
        { ...ZERO, impressions: 900, engagements: 20, follows: 1 },
        { ...ZERO, impressions: 1000, engagements: 25, follows: 2 },
        { ...ZERO, impressions: 4000, engagements: 30, follows: 2 }
      ],
      { impressions: 1.8, engagementRate: 2, follows: 1.5 }
    ],
    [
      "a median of 0 follows: follows null",
      { ...ZERO, impressions: 500, engagements: 10, follows: 2 },
      [
        { ...ZERO, impressions: 500, engagements: 10 },
        { ...ZERO, impressions: 1000, engagements: 20 },
        { ...ZERO, impressions: 250, engagements: 5 }
      ],
      { impressions: 1, engagementRate: 1, follows: null }
    ],
    [
      "two posts to compare with: null",
      { ...ZERO, impressions: 500 },
      [{ ...ZERO, impressions: 500 }, { ...ZERO, impressions: 600 }],
      null
    ]
  ])("%s", (_name, metrics, posts, expected) => {
    assert.deepStrictEqual(relativeOf(metrics, mediansOf(posts)), expected)
  })
})
