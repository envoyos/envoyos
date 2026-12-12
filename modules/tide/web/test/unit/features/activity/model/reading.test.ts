import { assert, describe, it } from "@effect/vitest"
import { dwellWords, readLine } from "../../../../../src/features/activity/model/reading.ts"

describe("dwellWords", () => {
  it.each(
    [
      ["under a second rounds up to one", 300, "1 s"],
      ["seconds", 42_400, "42 s"],
      ["minutes and seconds", 125_000, "2 min 5 s"],
      ["whole minutes", 180_000, "3 min"]
    ] as const
  )("%s: %s", (_, ms, expected) => {
    assert.strictEqual(dwellWords(ms), expected)
  })
})

describe("readLine", () => {
  it.each(
    [
      ["read once", 1, "Read for 8 s"],
      ["read twice", 2, "Read for 8 s, twice"],
      ["read more often", 5, "Read for 8 s, 5 times"]
    ] as const
  )("%s: %s", (_, views, expected) => {
    assert.strictEqual(readLine({ dwellMs: 8_000, views }), expected)
  })
})
