import { assert, describe, it } from "@effect/vitest"

import {
  blockMinutesAt,
  clampZoom,
  hourLabel,
  positionBlocks,
  snapToGrid,
  timeLabel,
  zoomedScroll
} from "../../../src/tide/calendar/layout.ts"

const DAY = new Date(2026, 11, 10)
const at = (hour: number, minute = 0) => new Date(2026, 11, 10, hour, minute)

describe("snapToGrid", () => {
  it.each([
    ["rounds down below half a step", 547, 540],
    ["rounds up from half a step", 548, 555],
    ["keeps a step", 555, 555]
  ])("%s", (_, minutes, expected) => {
    assert.strictEqual(snapToGrid(minutes, 15), expected)
  })
})

describe("blockMinutesAt", () => {
  it.each([
    ["covers 30 minutes where they are tall enough", 112, 30],
    ["covers more where 30 minutes would be under 56px", 64, 52.5]
  ])("%s", (_, hourHeight, expected) => {
    assert.strictEqual(blockMinutesAt(hourHeight), expected)
  })
})

describe("positionBlocks", () => {
  it("a block alone fills the column but the right gap", () => {
    const [placed] = positionBlocks([{ id: "a", start: at(9) }], DAY, 6, 24)
    assert.deepStrictEqual(placed && { ...placed, item: placed.item.id }, {
      item: "a",
      top: (180 / 1080) * 100,
      height: (30 / 1080) * 100,
      left: 0,
      width: 92,
      column: 0
    })
  })

  it("two blocks within 30 minutes sit side by side, overlapping by 8%", () => {
    const placed = positionBlocks([{ id: "a", start: at(9) }, { id: "b", start: at(9, 15) }], DAY, 6, 24)
    assert.deepStrictEqual(placed.map(({ column, left, width }) => ({ column, left, width })), [
      { column: 0, left: 0, width: 50 },
      { column: 1, left: 42, width: 50 }
    ])
  })

  it("blocks 30 minutes apart each get the whole column", () => {
    const placed = positionBlocks([{ id: "a", start: at(9) }, { id: "b", start: at(9, 30) }], DAY, 6, 24)
    assert.deepStrictEqual(placed.map(({ column, width }) => ({ column, width })), [
      { column: 0, width: 92 },
      { column: 0, width: 92 }
    ])
  })

  it("blocks 30 minutes apart sit side by side when a block covers 45", () => {
    const placed = positionBlocks([{ id: "a", start: at(9) }, { id: "b", start: at(9, 30) }], DAY, 6, 24, 8, 45)
    assert.deepStrictEqual(placed.map(({ column, height }) => ({ column, height })), [
      { column: 0, height: (45 / 1080) * 100 },
      { column: 1, height: (45 / 1080) * 100 }
    ])
  })

  it.each([
    ["another day", new Date(2026, 11, 11, 9)],
    ["before the first hour", at(5, 45)]
  ])("a block on %s is left out", (_, start) => {
    assert.deepStrictEqual(positionBlocks([{ id: "a", start }], DAY, 6, 24), [])
  })

  it("a block in the last half hour keeps its height inside the grid", () => {
    const [placed] = positionBlocks([{ id: "a", start: at(23, 45) }], DAY, 6, 24)
    assert.strictEqual(placed?.top, (1050 / 1080) * 100)
  })
})

describe("hourLabel", () => {
  it.each(
    [
      [9, 24, "09:00"],
      [24, 24, "00:00"],
      [0, 12, "12 AM"],
      [12, 12, "12 PM"],
      [15, 12, "3 PM"]
    ] as const
  )("%s on a %s-hour clock reads %s", (hour, cycle, expected) => {
    assert.strictEqual(hourLabel(hour, cycle), expected)
  })
})

describe("timeLabel", () => {
  it.each(
    [
      [1068, 24, "17:48"],
      [1068, 12, "5:48 PM"],
      [5, 12, "12:05 AM"]
    ] as const
  )("%s minutes on a %s-hour clock reads %s", (minutes, cycle, expected) => {
    assert.strictEqual(timeLabel(minutes, cycle), expected)
  })
})

describe("clampZoom", () => {
  it.each([
    ["below the fitted height: fitted", 0.5, 1],
    ["within the range: kept", 1.8, 1.8],
    ["past two and a half: two and a half", 4, 2.5]
  ])("%s", (_, zoom, expected) => {
    assert.strictEqual(clampZoom(zoom), expected)
  })
})

describe("zoomedScroll", () => {
  it("doubling the hour keeps the time under the anchor in place", () => {
    // 300px scrolled, anchor 100px down: content 400px under it, 800px after doubling
    assert.strictEqual(zoomedScroll(300, 100, 48, 96), 700)
  })

  it("zooming out at the top never scrolls above it", () => {
    assert.strictEqual(zoomedScroll(0, 200, 96, 48), 0)
  })
})
