import { assert, describe, it } from "@effect/vitest"

import { linkSegments } from "../../../src/tide/calendar/links.ts"

// Two days from 06:00 to 24:00 (18 hours), 30-minute blocks, no gap on the right.
const DAYS = [new Date(2026, 11, 14), new Date(2026, 11, 15)]
const GRID = { dayStartHour: 6, dayEndHour: 24, blockMinutes: 30, rightGap: 0 }
const at = (day: number, hour: number) => new Date(2026, 11, 14 + day, hour)

describe("linkSegments", () => {
  it("joins blocks on two days from the first's right edge to the second's left, at their middles", () => {
    const blocks = [{ id: "post", start: at(0, 15) }, { id: "quote", start: at(1, 9) }]

    const segments = linkSegments([{ from: "quote", to: "post" }], DAYS, blocks, GRID)

    // 15:00 is 9 of 18 hours down (50%), 09:00 is 3 (16.67%); a block is half an hour (2.78%) high.
    const half = (30 / (18 * 60)) * 100 / 2
    assert.deepStrictEqual(segments, [{ key: "quote:post", x1: 50, y1: 50 + half, x2: 50, y2: (3 / 18) * 100 + half }])
  })

  it("joins blocks on one day from the first's bottom to the second's top", () => {
    const blocks = [{ id: "post", start: at(0, 9) }, { id: "quote", start: at(0, 12) }]

    const segments = linkSegments([{ from: "post", to: "quote" }], DAYS, blocks, GRID)

    const height = (30 / (18 * 60)) * 100
    assert.deepStrictEqual(segments, [{
      key: "post:quote",
      x1: 25,
      y1: (3 / 18) * 100 + height,
      x2: 25,
      y2: (6 / 18) * 100
    }])
  })

  it("draws nothing when a block is off the days shown", () => {
    const blocks = [{ id: "post", start: at(0, 9) }, { id: "quote", start: at(3, 9) }]

    assert.deepStrictEqual(linkSegments([{ from: "post", to: "quote" }], DAYS, blocks, GRID), [])
  })
})
