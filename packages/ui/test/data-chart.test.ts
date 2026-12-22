import { assert, describe, it } from "@effect/vitest"

import { niceMax, percentShares, sparseLabels } from "../src/lib/data-chart.ts"

describe("niceMax", () => {
  it("gives one unit per gridline for a series with no usable maximum", () => {
    assert.deepStrictEqual(
      [niceMax(Number.NaN), niceMax(0), niceMax(-3), niceMax(Number.POSITIVE_INFINITY)],
      [4, 4, 4, 4]
    )
  })

  it("rounds a maximum up to an even gridline", () => {
    assert.strictEqual(niceMax(37), 40)
  })
})

describe("sparseLabels", () => {
  it("labels nothing on an empty axis", () => {
    assert.deepStrictEqual([...sparseLabels(0, 5)], [])
  })
})

describe("percentShares", () => {
  it("rounds shares so they add up to 100", () => {
    assert.deepStrictEqual(percentShares([1, 1, 1]), [34, 33, 33])
    assert.deepStrictEqual(percentShares([1, 1, 1, 1, 1, 1]), [17, 17, 17, 17, 16, 16])
  })

  it("gives every value 0 of an empty total", () => {
    assert.deepStrictEqual(percentShares([0, 0]), [0, 0])
  })
})
