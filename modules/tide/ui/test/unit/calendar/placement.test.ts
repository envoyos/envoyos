import { assert, describe, it } from "@effect/vitest"

import { firstSlot, stepSlot } from "../../../src/tide/calendar/placement.ts"

const GRID = { dayStartHour: 6, dayEndHour: 24, snapMinutes: 15 }
const WEEK = Array.from({ length: 7 }, (_, index) => new Date(2026, 11, 7 + index))

describe("firstSlot", () => {
  it.each([
    ["today shown: the next quarter hour after now", new Date(2026, 11, 10, 14, 7), new Date(2026, 11, 10, 14, 15)],
    ["exactly on a quarter hour: the next one", new Date(2026, 11, 10, 14, 15), new Date(2026, 11, 10, 14, 30)],
    ["before the grid opens: its first slot today", new Date(2026, 11, 10, 3, 0), new Date(2026, 11, 10, 6, 0)],
    ["after the last slot: 09:00 on the first day", new Date(2026, 11, 10, 23, 50), new Date(2026, 11, 7, 9, 0)],
    ["another week: 09:00 on its first day", new Date(2026, 11, 20, 12, 0), new Date(2026, 11, 7, 9, 0)]
  ])("%s", (_, now, expected) => {
    assert.deepStrictEqual(firstSlot(WEEK, now, GRID), expected)
  })

  it("a grid opening after 09:00: its first hour", () => {
    assert.deepStrictEqual(
      firstSlot(WEEK, new Date(2026, 11, 20), { ...GRID, dayStartHour: 10 }),
      new Date(2026, 11, 7, 10, 0)
    )
  })
})

describe("stepSlot", () => {
  const slot = new Date(2026, 11, 10, 14, 30)

  it.each([
    ["up: 15 minutes earlier", "ArrowUp", new Date(2026, 11, 10, 14, 15)],
    ["down: 15 minutes later", "ArrowDown", new Date(2026, 11, 10, 14, 45)],
    ["left: the day before", "ArrowLeft", new Date(2026, 11, 9, 14, 30)],
    ["right: the day after", "ArrowRight", new Date(2026, 11, 11, 14, 30)],
    ["any other key: nothing", "Tab", null]
  ])("%s", (_, key, expected) => {
    assert.deepStrictEqual(stepSlot(slot, key, GRID), expected)
  })

  it.each([
    ["up from the first slot: nothing", new Date(2026, 11, 10, 6, 0), "ArrowUp"],
    ["down from the last slot: nothing", new Date(2026, 11, 10, 23, 45), "ArrowDown"]
  ])("%s", (_, from, key) => {
    assert.strictEqual(stepSlot(from, key, GRID), null)
  })
})
