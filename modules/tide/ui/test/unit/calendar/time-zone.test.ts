import { assert, describe, it } from "@effect/vitest"

import { fromWallClock, toWallClock } from "../../../src/tide/calendar/time-zone.ts"

const read = (
  date: Date
) => [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours(), date.getMinutes()]

describe("toWallClock", () => {
  it("an instant reads Kolkata's clock", () => {
    assert.deepStrictEqual(read(toWallClock(new Date("2026-12-09T20:00:00Z"), "Asia/Kolkata")), [2026, 12, 10, 1, 30])
  })

  it("no zone: the instant itself", () => {
    const instant = new Date("2026-12-09T20:00:00Z")
    assert.strictEqual(toWallClock(instant), instant)
  })
})

describe("fromWallClock", () => {
  it("Kolkata's 01:30 is the instant it reads", () => {
    assert.strictEqual(
      fromWallClock(new Date(2026, 11, 10, 1, 30), "Asia/Kolkata").toISOString(),
      "2026-12-09T20:00:00.000Z"
    )
  })

  it("a time New York's clocks skip lands after the gap", () => {
    assert.strictEqual(
      fromWallClock(new Date(2026, 2, 8, 2, 30), "America/New_York").toISOString(),
      "2026-03-08T07:30:00.000Z"
    )
  })
})
