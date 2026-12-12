import { assert, describe, it } from "@effect/vitest"
import { bestSlotsOn, type BestTimesGrid, bestTimesGridOf, bestTimesOf } from "@envoyos/tide-domain/results/BestTimes"

describe("bestTimesOf", () => {
  it("the busiest hours, far enough apart: most active first", () => {
    const slots = [
      { weekday: 1, hour: 9, activity: 50 },
      { weekday: 1, hour: 18, activity: 80 },
      { weekday: 3, hour: 12, activity: 60 },
      { weekday: 5, hour: 7, activity: 10 }
    ]

    assert.deepStrictEqual(bestTimesOf(slots, { count: 3, gapHours: 3 }), [
      { weekday: 1, hour: 18, activity: 80 },
      { weekday: 3, hour: 12, activity: 60 },
      { weekday: 1, hour: 9, activity: 50 }
    ])
  })

  it("an hour too close to a busier one: skipped for the next", () => {
    const slots = [
      { weekday: 1, hour: 9, activity: 50 },
      { weekday: 1, hour: 11, activity: 45 },
      { weekday: 2, hour: 9, activity: 20 }
    ]

    assert.deepStrictEqual(bestTimesOf(slots, { count: 2, gapHours: 3 }), [
      { weekday: 1, hour: 9, activity: 50 },
      { weekday: 2, hour: 9, activity: 20 }
    ])
  })

  it("Saturday night and Sunday morning: close across the week's end", () => {
    const slots = [{ weekday: 6, hour: 23, activity: 50 }, { weekday: 0, hour: 1, activity: 40 }]

    assert.deepStrictEqual(bestTimesOf(slots, { count: 2, gapHours: 3 }), [{ weekday: 6, hour: 23, activity: 50 }])
  })

  it("hours with no activity: never chosen", () => {
    assert.deepStrictEqual(bestTimesOf([{ weekday: 1, hour: 9, activity: 0 }], { count: 1, gapHours: 3 }), [])
  })
})

describe("bestTimesGridOf", () => {
  const at = (grid: BestTimesGrid, weekday: number, hour: number) => grid.cells[weekday * 24 + hour]!.activity
  const posts = (n: number, weekday: number, hour: number) =>
    Array.from({ length: n }, () => ({ weekday, hour, relativeImpressions: 2 }))

  it("uses audience alone under 20 posts", () => {
    const grid = bestTimesGridOf({
      posts: posts(19, 1, 9),
      audience: [{ weekday: 2, hour: 18, activity: 40 }, { weekday: 3, hour: 8, activity: 10 }],
      timeZone: "UTC"
    })

    assert.deepStrictEqual([grid.basis, at(grid, 2, 18), at(grid, 3, 8), at(grid, 1, 9)], ["audience", 1, 0.25, 0])
  })

  it("is basis none with no posts and no audience", () => {
    const grid = bestTimesGridOf({ posts: [], audience: [], timeZone: "UTC" })

    assert.deepStrictEqual(
      [grid.basis, grid.cells.length, grid.cells.every((cell) => cell.activity === 0)],
      ["none", 168, true]
    )
  })

  it("smooths Saturday 23:00 into Sunday 00:00", () => {
    const grid = bestTimesGridOf({ posts: posts(20, 6, 23), audience: [], timeZone: "UTC" })

    assert.deepStrictEqual(
      [grid.basis, at(grid, 6, 22), at(grid, 6, 23), at(grid, 0, 0), at(grid, 0, 1)],
      ["posts", 0.5, 1, 0.5, 0]
    )
  })

  it("weighs posts by the audience at 20 posts", () => {
    const grid = bestTimesGridOf({
      posts: [...posts(10, 1, 9), ...posts(10, 1, 15)],
      audience: [{ weekday: 1, hour: 15, activity: 10 }],
      timeZone: "UTC"
    })

    assert.deepStrictEqual([at(grid, 1, 15), at(grid, 1, 9)], [1, 0.5])
  })
})

describe("bestSlotsOn", () => {
  const grid = bestTimesGridOf({
    posts: [],
    audience: [
      { weekday: 3, hour: 7, activity: 90 },
      { weekday: 3, hour: 8, activity: 80 },
      { weekday: 3, hour: 13, activity: 60 },
      { weekday: 3, hour: 23, activity: 100 }
    ],
    timeZone: "UTC"
  })

  it("gives the best hours of the day picked, apart, past from and outside quiet hours, in time order", () => {
    const slots = bestSlotsOn(grid, "2026-12-16", {
      from: Date.UTC(2026, 11, 16, 7, 30),
      quietHours: { from: "22:00", to: "07:00" },
      count: 3,
      gapHours: 3
    })

    assert.deepStrictEqual(slots, [
      { at: Date.UTC(2026, 11, 16, 8), activity: 0.8 },
      { at: Date.UTC(2026, 11, 16, 13), activity: 0.6 }
    ])
  })
})
