import { assert, describe, it } from "@effect/vitest"
import { daysLeftWords, intervalWords } from "../../../../../src/features/growth/model/experiments.ts"

describe("intervalWords", () => {
  it.each(
    [
      ["above zero: beats", { diff: 0.6, low: 0.4, high: 1.1 }, "Question beats Statement by 0.4× to 1.1× your median"],
      [
        "below zero: trails",
        { diff: -0.5, low: -0.9, high: -0.2 },
        "Question trails Statement by 0.2× to 0.9× your median"
      ],
      [
        "across zero: no clear difference",
        { diff: 0.1, low: -0.3, high: 0.5 },
        "No clear difference between Question and Statement yet"
      ],
      ["none: too few", null, "Too few posts to compare Question with Statement yet"]
    ] as const
  )("%s", (_, interval, expected) => {
    assert.strictEqual(intervalWords("Question", "Statement", interval), expected)
  })
})

describe("daysLeftWords", () => {
  const NOW = Date.parse("2026-12-12T10:00:00Z")
  it.each(
    [
      ["twelve days and a bit", "2026-12-24T12:00:00Z", "13 days left"],
      ["under a day", "2026-12-12T20:00:00Z", "1 day left"],
      ["past its end", "2026-12-12T09:00:00Z", "Ends today"]
    ] as const
  )("%s", (_, endsAt, expected) => {
    assert.strictEqual(daysLeftWords(Date.parse(endsAt), NOW), expected)
  })
})
