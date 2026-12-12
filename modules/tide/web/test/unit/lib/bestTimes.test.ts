import { assert, describe, it } from "@effect/vitest"
import { activityAt } from "../../../src/lib/bestTimes.ts"

// Monday 09:00 is the only good hour, in Kiritimati (UTC+14): a zone no machine running the tests is in.
const grid = {
  basis: "posts" as const,
  timeZone: "Pacific/Kiritimati",
  cells: Array.from({ length: 168 }, (_, index) => ({
    weekday: Math.floor(index / 24),
    hour: index % 24,
    activity: index === 24 + 9 ? 1 : 0
  }))
}

describe("activityAt", () => {
  it("reads the hour in the grid's time zone", () => {
    assert.strictEqual(activityAt(grid, Date.parse("2026-12-13T19:45:00Z")), 1)
  })

  it("is 0 an hour later there", () => {
    assert.strictEqual(activityAt(grid, Date.parse("2026-12-13T20:45:00Z")), 0)
  })
})
