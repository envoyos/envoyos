import { assert, describe, it } from "@effect/vitest"

import { periodDays, periodStart, rangeLabel } from "../../../src/tide/calendar/period.ts"

const THURSDAY = new Date(2026, 11, 10, 15, 30)

describe("periodStart", () => {
  it.each(
    [
      ["a week starts on Monday", "week", new Date(2026, 11, 7)],
      ["3 days start on the day", "3day", new Date(2026, 11, 10)],
      ["a day starts at its midnight", "day", new Date(2026, 11, 10)]
    ] as const
  )("%s", (_, view, expected) => {
    assert.deepStrictEqual(periodStart(THURSDAY, view), expected)
  })

  it("a week can start on Sunday", () => {
    assert.deepStrictEqual(periodStart(THURSDAY, "week", 0), new Date(2026, 11, 6))
  })
})

describe("periodDays", () => {
  it("3 days from the start", () => {
    assert.deepStrictEqual(periodDays(new Date(2026, 11, 10), "3day"), [
      new Date(2026, 11, 10),
      new Date(2026, 11, 11),
      new Date(2026, 11, 12)
    ])
  })
})

describe("rangeLabel", () => {
  it.each([
    ["one day", [new Date(2026, 11, 10)], "Dec 10"],
    ["a week in one month", [new Date(2026, 11, 7), new Date(2026, 11, 13)], "Dec 7 – 13, 2026"],
    ["a week across months", [new Date(2026, 10, 30), new Date(2026, 11, 6)], "Nov 30 – Dec 6, 2026"],
    ["a week across years", [new Date(2026, 11, 28), new Date(2027, 0, 3)], "Dec 28, 2026 – Jan 3, 2027"],
    ["no days", [], ""]
  ])("%s", (_, days, expected) => {
    assert.strictEqual(rangeLabel(days), expected)
  })
})
