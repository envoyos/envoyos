import { assert, describe, it } from "@effect/vitest"
import { AnalyticsPoint } from "@envoyos/tide-domain/results/Results"
import * as DateTime from "effect/DateTime"
import { againstMedian, sinceWords, storyRanges } from "../../../../../src/features/growth/model/story.ts"

const HOUR = 3_600_000
const POSTED = Date.UTC(2026, 11, 1, 9, 0)

describe("sinceWords", () => {
  it.each([
    [45 * 60_000, "45m"],
    [6 * HOUR, "6h"],
    [47 * HOUR, "47h"],
    [72 * HOUR, "3d"]
  ])("%d ms: %s", (ms, expected) => {
    assert.strictEqual(sinceWords(ms), expected)
  })
})

describe("againstMedian", () => {
  it.each(
    [
      [2_400, 1_000, "2.4 times your median"],
      [1_050, 1_000, "About your median"],
      [500, 1_000, "50% of your median"],
      [500, 0, null],
      [null, 1_000, null]
    ] as const
  )("%s against %s: %s", (impressions, median, expected) => {
    assert.strictEqual(againstMedian(impressions, median), expected)
  })
})

describe("storyRanges", () => {
  it("a post four days old: the first day, three days and all, each from zero at posting", () => {
    const analytics = [3, 24, 72, 96].map((hours) =>
      new AnalyticsPoint({
        at: DateTime.makeUnsafe(POSTED + hours * HOUR),
        impressions: hours * 10,
        metrics: { Follows: hours }
      })
    )
    const ranges = storyRanges(analytics, "follows", POSTED, "UTC")
    assert.deepStrictEqual(
      ranges.map((range) => [range.id, range.points.map((point) => [point.at, point.value, point.tick])]),
      [
        ["24H", [[0, 0, "0h"], [3, 3, "3h"], [24, 24, "24h"]]],
        ["72H", [[0, 0, "0h"], [3, 3, "3h"], [24, 24, "24h"], [72, 72, "3d"]]],
        ["All", [[0, 0, "0h"], [3, 3, "3h"], [24, 24, "24h"], [72, 72, "3d"], [96, 96, "4d"]]]
      ]
    )
  })

  it("a post an hour old: only All", () => {
    const analytics = [new AnalyticsPoint({ at: DateTime.makeUnsafe(POSTED + HOUR), impressions: 50, metrics: {} })]
    assert.deepStrictEqual(storyRanges(analytics, "impressions", POSTED, "UTC").map((range) => range.id), ["All"])
  })
})
