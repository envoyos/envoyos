import { assert, describe, it } from "@effect/vitest"
import { nicheTrend, trendWords } from "../../../../../src/features/growth/model/niche.ts"

describe("nicheTrend", () => {
  it("runs of five, oldest first, from posts listed newest first", () => {
    // Newest first: the three newest on topic, then four off.
    const latest = [true, true, true, false, false, false, false]
    assert.deepStrictEqual(nicheTrend(latest), [0.2, 0.4, 0.6])
  })

  it("fewer than five posts: none", () => {
    assert.deepStrictEqual(nicheTrend([true, false]), [])
  })
})

describe("trendWords", () => {
  it.each(
    [
      [[0.4, 0.8], "Up from 40% a few posts ago"],
      [[1, 0.6], "Down from 100% a few posts ago"],
      [[0.8, 0.8], "Steady over your last posts"],
      [[0.8], null]
    ] as const
  )("%j: %s", (trend, expected) => {
    assert.strictEqual(trendWords(trend), expected)
  })
})
