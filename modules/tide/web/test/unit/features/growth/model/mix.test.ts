import { assert, describe, it } from "@effect/vitest"
import { FeedMix } from "@envoyos/tide-domain/feeds/Feeds"
import { mixLine, mixParts } from "../../../../../src/features/growth/model/mix.ts"

const mix = (followed: number, recommended: number, promoted: number) =>
  new FeedMix({ posts: followed + recommended + promoted, followed, recommended, promoted, topics: [], pushed: [] })

describe("mixParts", () => {
  it("each source in its fixed series slot", () => {
    assert.deepStrictEqual(mixParts(mix(30, 60, 10)), [
      { key: "followed", label: "People you follow", value: 30, slot: 1 },
      { key: "recommended", label: "Picked by X", value: 60, slot: 2 },
      { key: "promoted", label: "Ads", value: 10, slot: 3 }
    ])
  })
})

describe("mixLine", () => {
  it("X picks more: leads with X", () => {
    assert.strictEqual(mixLine(mix(30, 60, 10)), "X picks 60% of what you see; 30% comes from people you follow")
  })

  it("people followed bring more: leads with them", () => {
    assert.strictEqual(mixLine(mix(70, 25, 5)), "70% of what you see comes from people you follow; X picks 25%")
  })

  it("nothing captured: null", () => {
    assert.strictEqual(mixLine(mix(0, 0, 0)), null)
  })
})
