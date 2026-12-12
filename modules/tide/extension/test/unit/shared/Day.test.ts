import { assert, describe, it } from "@effect/vitest"
import { dayOf, startOfDay } from "../../../src/shared/Day.ts"

describe("startOfDay", () => {
  it.each([
    ["UTC", Date.UTC(2026, 11, 11, 10), 0, Date.UTC(2026, 11, 11)],
    ["India, after its midnight but before UTC's", Date.UTC(2026, 11, 10, 20), -330, Date.UTC(2026, 11, 10, 18, 30)],
    ["New York, before its midnight but after UTC's", Date.UTC(2026, 11, 11, 3), 300, Date.UTC(2026, 11, 10, 5)]
  ])("%s", (_name, at, offset, expected) => {
    assert.strictEqual(startOfDay(at, offset), expected)
  })
})

describe("dayOf", () => {
  it.each([
    ["UTC", Date.UTC(2026, 11, 11, 10), 0, "2026-12-11"],
    ["India, after its midnight but before UTC's", Date.UTC(2026, 11, 10, 20), -330, "2026-12-11"],
    ["New York, before its midnight but after UTC's", Date.UTC(2026, 11, 11, 3), 300, "2026-12-10"]
  ])("%s", (_name, at, offset, expected) => {
    assert.strictEqual(dayOf(at, offset), expected)
  })
})
