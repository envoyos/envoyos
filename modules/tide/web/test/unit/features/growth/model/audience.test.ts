import { assert, describe, it } from "@effect/vitest"
import { Audience } from "@envoyos/tide-domain/results/Results"
import { dimensionsOf, sharesOf } from "../../../../../src/features/growth/model/audience.ts"

const audience = new Audience({
  timeZone: "UTC",
  heatmap: [],
  bestTimes: [{ weekday: 2, hour: 20, activity: 0.9 }],
  breakdown: [
    { dimension: "gender", value: "female", count: 30 },
    { dimension: "gender", value: "male", count: 70 },
    { dimension: "country", value: "India", count: 10 }
  ]
})

describe("sharesOf", () => {
  it("largest first, each with its share and its value in words", () => {
    assert.deepStrictEqual(sharesOf(audience, "gender"), [
      { key: "male", label: "Men", count: 70, percent: 70 },
      { key: "female", label: "Women", count: 30, percent: 30 }
    ])
  })

  it("keeps smaller countries in the total and translates region codes", () => {
    const shown = new Audience({
      ...audience,
      breakdown: [{ dimension: "country", value: "IN", count: 8 }, { dimension: "country", value: "US", count: 2 }]
    })
    assert.deepStrictEqual(sharesOf(shown, "country", 1), [
      { key: "IN", label: "India", count: 8, percent: 80 },
      { key: "Other", label: "Other", count: 2, percent: 20 }
    ])
  })
  it("no rows of the dimension: none", () => {
    assert.deepStrictEqual(sharesOf(audience, "app"), [])
  })
})

describe("dimensionsOf", () => {
  it("the dimensions with rows, in the card's order", () => {
    assert.deepStrictEqual(dimensionsOf(audience), [["country", "Country"], ["gender", "Gender"]])
  })
})
