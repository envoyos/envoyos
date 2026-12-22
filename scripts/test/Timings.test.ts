import { assert, describe, it } from "@effect/vitest"

import { type Budget, overBudget, summarize } from "../ci/Timings.ts"

const budget: Budget = {
  source: "test",
  wall: { p50: 300, p95: 330 },
  jobs: { unit: { p50: 90, p95: 175 } }
}

const report = (wall: number, unit: number) => ({
  wall: summarize([wall]),
  jobs: [{ name: "unit", total: summarize([unit]) }, { name: "verify", total: summarize([900]) }]
})

describe("Timings", () => {
  it("takes nearest-rank percentiles without reordering the sample", () => {
    const sample = [50, 10, 40, 20, 30, 100, 90, 80, 70, 60]
    assert.deepStrictEqual(summarize(sample), { min: 10, p50: 60, p95: 100, max: 100 })
    assert.strictEqual(sample[0], 50)
  })

  it("passes at the budget and ignores jobs it has no budget for", () => {
    assert.deepStrictEqual(overBudget(budget, report(300, 90)), [])
  })

  it("names each percentile above its budget", () => {
    assert.deepStrictEqual(overBudget(budget, report(331, 176)), [
      "wall p50 331s exceeds 300s",
      "wall p95 331s exceeds 330s",
      "unit p50 176s exceeds 90s",
      "unit p95 176s exceeds 175s"
    ])
  })
})
