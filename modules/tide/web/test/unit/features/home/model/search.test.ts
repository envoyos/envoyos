import { assert, describe, it } from "@effect/vitest"
import * as Schema from "effect/Schema"
import { HomeSearch } from "../../../../../src/features/home/model/search.ts"

describe("HomeSearch", () => {
  it("reads show=kept", () => {
    assert.deepStrictEqual(Schema.decodeSync(HomeSearch)({ show: "kept" }), { show: "kept" })
  })

  it("reads show=media as Long form", () => {
    assert.deepStrictEqual(Schema.decodeSync(HomeSearch)({ show: "media" }), { show: "long" })
  })

  it("reads show=long as Long form", () => {
    assert.deepStrictEqual(Schema.decodeSync(HomeSearch)({ show: "long" }), { show: "long" })
  })

  it("drops order=expiring", () => {
    assert.strictEqual(Schema.decodeUnknownExit(HomeSearch)({ order: "expiring" })._tag, "Failure")
  })
})
