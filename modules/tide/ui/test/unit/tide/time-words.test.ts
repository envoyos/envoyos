import { assert, describe, it } from "@effect/vitest"

import { clock, postAge, timeLeft } from "../../../src/tide/time-words.ts"

const NOW = new Date(2026, 11, 10, 12, 0, 0)
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const before = (ms: number) => new Date(NOW.getTime() - ms)
const after = (ms: number) => new Date(NOW.getTime() + ms)

describe("postAge", () => {
  it.each([
    ["3 seconds ago reads now", before(3 * SECOND), "now"],
    ["a time ahead of the clock reads now", after(MINUTE), "now"],
    ["42 seconds", before(42 * SECOND), "42s"],
    ["5 minutes", before(5 * MINUTE), "5m"],
    ["59 minutes", before(59 * MINUTE + 59 * SECOND), "59m"],
    ["3 hours", before(3 * HOUR), "3h"],
    ["a day ago reads the date", before(DAY), "Dec 9"],
    ["another year adds the year", new Date(2025, 11, 4, 9, 0), "Dec 4, 2025"]
  ])("%s", (_, at, expected) => {
    assert.strictEqual(postAge(at, NOW), expected)
  })
})

describe("timeLeft", () => {
  it.each([
    ["days and hours", after(2 * DAY + 4 * HOUR + 30 * MINUTE), "2d 4h"],
    ["whole days", after(3 * DAY + 20 * MINUTE), "3d"],
    ["hours and minutes", after(3 * HOUR + 12 * MINUTE), "3h 12m"],
    ["minutes", after(12 * MINUTE + 30 * SECOND), "12m"],
    ["seconds", after(45 * SECOND), "45s"]
  ])("%s", (_, end, expected) => {
    assert.strictEqual(timeLeft(NOW, end), expected)
  })

  it("is null at the end", () => {
    assert.isNull(timeLeft(NOW, NOW))
  })

  it("is null after the end", () => {
    assert.isNull(timeLeft(NOW, before(MINUTE)))
  })
})

describe("clock", () => {
  it.each([
    ["seconds", 5, "0:05"],
    ["minutes", 760.9, "12:40"],
    ["hours", 3723, "1:02:03"],
    ["negative is zero", -4, "0:00"],
    ["an unknown length is zero", Number.NaN, "0:00"]
  ])("%s", (_, seconds, expected) => {
    assert.strictEqual(clock(seconds), expected)
  })
})
