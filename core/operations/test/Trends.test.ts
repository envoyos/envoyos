import { assert, describe, it } from "@effect/vitest"

import { latencyBetween, summarize } from "../src/Trends.ts"

const minute = 60_000

describe("summarize", () => {
  it("adds up requests, averages levels and leaves steps without a sample empty", () => {
    const trends = summarize(
      [
        { at: 0, values: { requests: 100 } },
        { at: 61 * minute, values: { requests: 2, memory_bytes: 10 } },
        { at: 61 * minute + 15_000, values: { requests: 3, memory_bytes: 20 } },
        { at: 63 * minute, values: { requests: 4, memory_bytes: 40 } }
      ],
      60 * minute,
      120 * minute
    )

    assert.deepStrictEqual(trends.series.requests?.slice(0, 5), [null, 5, null, 4, null])
    assert.deepStrictEqual(trends.series.memory_bytes?.slice(0, 5), [null, 15, null, 40, null])
    assert.deepStrictEqual(trends.latest, { requests: 9, memory_bytes: 40 })
  })
})

describe("latencyBetween", () => {
  it("reads the 95th percentile of the requests between two reads", () => {
    const before = new Map([[0.1, 50], [0.5, 100], [1, 100]])
    const after = new Map([[0.1, 60], [0.5, 120], [1, 120]])

    assert.closeTo(latencyBetween(before, after)!, 460, 1)
    assert.isUndefined(latencyBetween(after, after))
  })
})
