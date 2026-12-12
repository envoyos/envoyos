import { assert, describe, it } from "@effect/vitest"
import { MetricSnapshot } from "@envoyos/tide-domain/library/PostCard"
import * as DateTime from "effect/DateTime"
import { metricSeries } from "../../../../../src/features/library/model/metrics.ts"

const HOUR = 3_600_000
// Tuesday 8 December 2026, 09:00 UTC.
const START = Date.UTC(2026, 11, 8, 9)
const snapshot = (at: number, views: number | null, likes: number) =>
  new MetricSnapshot({ at: DateTime.makeUnsafe(at), views, likes, replies: 0, reposts: 0, quotes: 0, bookmarks: 0 })

describe("metricSeries", () => {
  it("within two days: one series per count above zero, ticked by the hour", () => {
    assert.deepStrictEqual(metricSeries([snapshot(START, 100, 0), snapshot(START + 3 * HOUR, 400, 7)], "UTC"), [
      {
        metric: "views",
        label: "Views",
        points: [
          { value: 100, label: "Tue 8 Dec, 09:00", tick: "09:00" },
          { value: 400, label: "Tue 8 Dec, 12:00", tick: "12:00" }
        ]
      },
      {
        metric: "likes",
        label: "Likes",
        points: [
          { value: 0, label: "Tue 8 Dec, 09:00", tick: "09:00" },
          { value: 7, label: "Tue 8 Dec, 12:00", tick: "12:00" }
        ]
      }
    ])
  })

  it("over longer: ticked by the day", () => {
    const [views] = metricSeries([snapshot(START, 100, 0), snapshot(START + 72 * HOUR, 400, 0)], "UTC")
    assert.deepStrictEqual(views?.points.map((point) => point.tick), ["8 Dec", "11 Dec"])
  })

  it("views X never showed: no views series", () => {
    assert.deepStrictEqual(metricSeries([snapshot(START, null, 3)], "UTC").map((series) => series.metric), ["likes"])
  })

  it("dated in the user's time zone", () => {
    const [views] = metricSeries([snapshot(START, 5, 0)], "Asia/Kolkata")
    assert.deepStrictEqual(views?.points, [{ value: 5, label: "Tue 8 Dec, 14:30", tick: "14:30" }])
  })

  it("never seen: no series", () => {
    assert.deepStrictEqual(metricSeries([], "UTC"), [])
  })
})
