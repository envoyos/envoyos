import { assert, describe, it } from "@effect/vitest"
import { bannerOf } from "../../../../../src/features/growth/model/health.ts"

const flag = (code: "reachDrop" | "noPosts" | "captureStale" | "replyRatioLow") => ({ code, value: 1, threshold: 1 })

describe("bannerOf", () => {
  it("leads with a reach drop over the others, and counts them", () => {
    assert.deepStrictEqual(bannerOf([flag("replyRatioLow"), flag("reachDrop"), flag("noPosts")]), {
      lead: flag("reachDrop"),
      others: 2
    })
  })

  it("never makes a banner of a stale capture", () => {
    assert.strictEqual(bannerOf([flag("captureStale")]), null)
  })

  it("is none with no flags", () => {
    assert.strictEqual(bannerOf([]), null)
  })
})
