import { assert, describe, it } from "@effect/vitest"
import { isRepurposable } from "@envoyos/tide-domain/results/Repurpose"

const CANDIDATE = { relativeImpressions: 2, final: true, ageDays: 7, lastRepurposedDaysAgo: null }

describe("isRepurposable", () => {
  it.each(
    [
      ["2× the median: yes", {}, true],
      ["1.99×: no", { relativeImpressions: 1.99 }, false],
      ["6 days old: no", { ageDays: 6 }, false],
      ["repurposed 59 days ago: no", { lastRepurposedDaysAgo: 59 }, false],
      ["repurposed 60 days ago: yes", { lastRepurposedDaysAgo: 60 }, true],
      ["not final: no", { final: false }, false]
    ] as const
  )("%s", (_name, change, expected) => {
    assert.strictEqual(isRepurposable({ ...CANDIDATE, ...change }), expected)
  })
})
