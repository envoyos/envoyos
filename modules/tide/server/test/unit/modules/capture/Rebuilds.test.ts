import { assert, describe, it } from "@effect/vitest"
import { sampleOf } from "../../../../src/modules/capture/Rebuilds.ts"

describe("sampleOf", () => {
  it.each(
    [
      [[1, 2, 3], 5, [1, 2, 3]],
      [[1, 2, 3, 4, 5, 6], 3, [1, 3, 5]],
      [[1, 2, 3], 0, []]
    ] as const
  )("%j, %i: %j", (ids, count, expected) => {
    assert.deepStrictEqual(sampleOf(ids, count), expected)
  })
})
