import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import { toggledKind, withSearch } from "../../../../../src/features/activity/model/search.ts"

const MINE = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")

describe("withSearch", () => {
  it("sets the account beside the view", () => {
    assert.deepStrictEqual(withSearch({ view: "links" }, { account: MINE }), { account: MINE, view: "links" })
  })

  it("leaves out the defaults: the timeline, two seconds, read whether engaged or not", () => {
    assert.deepStrictEqual(
      withSearch({ view: "reading", dwell: 10 }, { view: "timeline", dwell: 2, unengaged: false }),
      {}
    )
  })

  it("keeps kinds in the toolbar's order", () => {
    assert.deepStrictEqual(withSearch({}, { kinds: ["search", "action"] }), { kinds: ["action", "search"] })
  })

  it("leaves out every kind picked, which is no filter", () => {
    assert.deepStrictEqual(withSearch({}, { kinds: ["action", "read", "click", "video", "search"] }), {})
  })

  it("leaves out no kinds picked", () => {
    assert.deepStrictEqual(withSearch({ kinds: ["read"] }, { kinds: [] }), {})
  })

  it("keeps a longer dwell and the unengaged filter", () => {
    assert.deepStrictEqual(withSearch({ view: "reading" }, { dwell: 30, unengaged: true }), {
      view: "reading",
      dwell: 30,
      unengaged: true
    })
  })
})

describe("toggledKind", () => {
  it("no kinds: the one pressed", () => {
    assert.deepStrictEqual(toggledKind(undefined, "read"), ["read"])
  })

  it("a kind already on: taken away", () => {
    assert.deepStrictEqual(toggledKind(["read", "video"], "read"), ["video"])
  })

  it("a kind off: added after the others", () => {
    assert.deepStrictEqual(toggledKind(["video"], "action"), ["video", "action"])
  })
})
