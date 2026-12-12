import { assert, describe, it } from "@effect/vitest"
import { PostCard } from "@envoyos/tide-domain/library/PostCard"
import { Growth } from "@envoyos/tide-domain/results/Results"
import { XPost } from "@envoyos/tide-domain/x/XPost"
import * as DateTime from "effect/DateTime"
import { growthRanges, openingOf } from "../../../../../src/features/growth/model/followers.ts"
import { SAMPLE_POST } from "../../../../../src/lib/samples.ts"

const DAY = 86_400_000
const END = Date.UTC(2026, 11, 10)

describe("openingOf", () => {
  it("short text: as it is, spaces folded", () => {
    assert.strictEqual(openingOf("Shipped\n\nit today."), "Shipped it today.")
  })

  it("long text: cut at a word, with an ellipsis", () => {
    assert.strictEqual(openingOf("One two three four five six seven", 20), "One two three four…")
  })
})

describe("growthRanges", () => {
  it("40 days: 7D and 30D within it, the 90D range holding all 40; the marker ringed on the day it went out", () => {
    const posted = new PostCard({
      ...SAMPLE_POST,
      post: new XPost({
        ...SAMPLE_POST.post,
        text: "Big post",
        createdAt: DateTime.makeUnsafe(END - 2 * DAY + 3_600_000)
      })
    })
    const growth = new Growth({
      followers: Array.from({ length: 40 }, (_, index) => ({
        day: DateTime.makeUnsafe(END - (39 - index) * DAY),
        followers: 1_000 + index
      })),
      markers: [{ card: posted, follows: 12, impressions: 4_000 }]
    })
    const ranges = growthRanges(growth, "UTC")
    assert.deepStrictEqual(ranges.map((range) => [range.id, range.points.length]), [
      ["7D", 7],
      ["30D", 30],
      ["90D", 40]
    ])
    assert.deepStrictEqual(
      ranges[0]?.points.filter((point) => point.marker !== undefined),
      [{ value: 1_037, label: "Tue 8 Dec", tick: "8 Dec", marker: "Big post (+12 follows)" }]
    )
  })

  it("a single day: one range, too short to draw", () => {
    const growth = new Growth({ followers: [{ day: DateTime.makeUnsafe(END), followers: 10 }], markers: [] })
    assert.deepStrictEqual(growthRanges(growth, "UTC").map((range) => [range.id, range.points.length]), [["90D", 1]])
  })
})
