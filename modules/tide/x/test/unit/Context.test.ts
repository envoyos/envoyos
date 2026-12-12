import { assert, describe, it } from "@effect/vitest"
import { aboutOf, restUsersOf, trendsOf } from "@envoyos/tide-x/Context"
import * as DateTime from "effect/DateTime"
import { responseFixture } from "../utils/Fixtures.ts"

describe("trendsOf", () => {
  it("a real sidebar: trends in order, an ad marked", () => {
    assert.deepStrictEqual(trendsOf(responseFixture("ExploreSidebar")).slice(0, 3), [
      { name: "XEV9eSTILUXE", context: "Promoted by Mahindra Electric Origin SUVs", promoted: true, position: 1 },
      { name: "#CycloneKaani", context: null, promoted: false, position: 2 },
      { name: "Cameron Green", context: null, promoted: false, position: 3 }
    ])
  })
})

describe("aboutOf", () => {
  it("a real response: where it's based, its handle's changes and since when verified", () => {
    assert.deepStrictEqual(aboutOf(responseFixture("AboutAccountQuery")), {
      userId: "2033236859179159552",
      basedIn: "France",
      source: "Serbia App Store",
      handleChanges: 1,
      lastHandleChange: DateTime.makeUnsafe("2026-03-15T17:40:41.305Z"),
      verifiedSince: DateTime.makeUnsafe("2026-04-09T16:51:38.039Z")
    } as never)
  })

  it("a response without it: nothing", () => {
    assert.strictEqual(aboutOf({ data: {} }), undefined)
  })
})

describe("restUsersOf", () => {
  it("a real list of people, with how they stand towards the account", () => {
    const people = restUsersOf(responseFixture("/1.1/friends/following/list.json"))

    assert.deepStrictEqual(
      [people.length, people[0]?.user.handle, people[0]?.relationship],
      [3, "1clawAI", { following: true, followedBy: true }]
    )
  })

  it("real recommendations", () => {
    const people = restUsersOf(responseFixture("/1.1/users/recommendations.json"))

    assert.deepStrictEqual([people.length, people[0]?.user.handle], [2, "tuxbrother"])
  })
})
