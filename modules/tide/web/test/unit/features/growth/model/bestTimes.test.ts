import { assert, describe, it } from "@effect/vitest"
import { basisCaption, bestTimeWords } from "../../../../../src/features/growth/model/bestTimes.ts"

describe("basisCaption", () => {
  it.each(
    [
      ["posts", "From your posts and when your followers are active"],
      ["audience", "From when your followers are active: post 20 times to see your own"],
      ["none", null]
    ] as const
  )("%s", (basis, expected) => {
    assert.strictEqual(basisCaption(basis), expected)
  })
})

describe("bestTimeWords", () => {
  it("the first best time", () => {
    assert.strictEqual(bestTimeWords([{ weekday: 2, hour: 20 }, { weekday: 4, hour: 9 }]), "Tuesdays at 20:00")
  })

  it("none: null", () => {
    assert.strictEqual(bestTimeWords([]), null)
  })
})
