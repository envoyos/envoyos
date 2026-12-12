import { assert, describe, it } from "@effect/vitest"
import { armAllowed, nextArm } from "@envoyos/tide-domain/experiments/Arms"
import { bootstrapMedianDiff } from "@envoyos/tide-domain/experiments/Bootstrap"

describe("nextArm", () => {
  it.each(
    [
      ["the arm with the fewest", [["question", 3], ["statement", 2]], "statement"],
      ["ties go to the first arm", [["question", 2], ["statement", 2], ["list", 2]], "question"]
    ] as const
  )("%s", (_name, counts, expected) => {
    assert.strictEqual(nextArm(counts), expected)
  })
})

describe("armAllowed", () => {
  it.each(
    [
      ["equal counts allow any arm", [["question", 2], ["statement", 2]], "statement", true],
      ["a lead of one allows the other arm", [["question", 3], ["statement", 2]], "statement", true],
      ["a lead of one refuses the leader", [["question", 3], ["statement", 2]], "question", false],
      ["an arm the experiment hasn't is refused", [["question", 2], ["statement", 2]], "list", false]
    ] as const
  )("%s", (_name, counts, arm, expected) => {
    assert.strictEqual(armAllowed(counts, arm), expected)
  })
})

describe("bootstrapMedianDiff", () => {
  it("gives a fixed interval for a fixed seed", () => {
    const result = bootstrapMedianDiff([1, 1.2, 0.8, 1.1, 0.9], [1.6, 2.1, 1.4, 1.9, 1.7], { seed: 42 })

    assert.deepStrictEqual(result, { diff: 0.7, low: 0.4, high: 1.1 })
  })

  it("is null when an arm has 2 values", () => {
    assert.strictEqual(bootstrapMedianDiff([1, 2], [1, 2, 3], { seed: 42 }), null)
  })
})
