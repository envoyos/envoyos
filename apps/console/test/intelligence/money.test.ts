/**
 * Tests dollar parsing and microdollar conversion for AI budgets.
 */
import { assert, describe, it } from "@effect/vitest"

import { isMoney, microdollars } from "../../src/features/intelligence/model/spend.ts"

describe("money", () => {
  it("converts typed dollars to microdollars without floating point error", () => {
    const cases = [
      ["0", 0],
      ["0.1", 100_000],
      [".25", 250_000],
      ["19.99", 19_990_000],
      ["0.000001", 1],
      [" 3.5 ", 3_500_000]
    ] as const

    for (const [text, amount] of cases) assert.strictEqual(microdollars(text), amount, text)
  })

  it("accepts up to six decimals within the protocol limit", () => {
    const cases = [
      ["1", true],
      ["0.000001", true],
      ["1000000", true],
      ["0.0000001", false],
      ["1000000.000001", false],
      ["-1", false],
      ["1e3", false],
      ["", false]
    ] as const

    for (const [text, valid] of cases) assert.strictEqual(isMoney(text), valid, text)
  })
})
