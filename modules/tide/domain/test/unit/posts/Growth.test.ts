import { assert, describe, it } from "@effect/vitest"
import { growthOf } from "@envoyos/tide-domain/posts/Growth"

const FIRST = { at: 0, views: 1000, likes: 10, replies: 2, reposts: 1, quotes: 0, bookmarks: 1 }

describe("growthOf", () => {
  it("an hour later: views and engagements gained in that hour", () => {
    const last = { ...FIRST, at: 3_600_000, views: 1600, likes: 20, replies: 3 }

    assert.deepStrictEqual(growthOf(FIRST, last), { hours: 1, viewsPerHour: 600, engagementsPerHour: 11 })
  })

  it("views missing at either sighting: no views rate", () => {
    const last = { ...FIRST, at: 3_600_000, views: null }

    assert.deepStrictEqual(growthOf(FIRST, last), { hours: 1, viewsPerHour: null, engagementsPerHour: 0 })
  })

  it("15 minutes apart: a rate", () => {
    assert.strictEqual(growthOf(FIRST, { ...FIRST, at: 900_000 })?.hours, 0.25)
  })

  it("14 minutes apart: none", () => {
    assert.strictEqual(growthOf(FIRST, { ...FIRST, at: 840_000 }), undefined)
  })
})
