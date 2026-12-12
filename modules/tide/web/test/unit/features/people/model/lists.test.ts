import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import { countLabel, replyQueue, withSearch } from "../../../../../src/features/people/model/lists.ts"

const MINE = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")

describe("withSearch", () => {
  it("sets a list beside the account", () => {
    assert.deepStrictEqual(withSearch({ account: MINE }, { list: "goingCold" }), { account: MINE, list: "goingCold" })
  })

  it("leaves out Waiting, the default tab", () => {
    assert.deepStrictEqual(withSearch({ list: "mutuals" }, { list: "waiting" }), {})
  })

  it("trims the words and leaves out blank ones", () => {
    assert.deepStrictEqual(withSearch({}, { q: "  ana " }), { q: "ana" })
    assert.deepStrictEqual(withSearch({ q: "ana" }, { q: "   " }), {})
  })

  it("cuts the words at 100 characters, as the API takes", () => {
    assert.strictEqual(withSearch({}, { q: "a".repeat(140) }).q?.length, 100)
  })
})

describe("countLabel", () => {
  it("the whole list on one page: its count", () => {
    assert.strictEqual(countLabel({ items: [1, 2, 3], nextPageToken: null }), "3")
  })

  it("more pages: the count with a plus", () => {
    assert.strictEqual(countLabel({ items: [1, 2], nextPageToken: "2" }), "2+")
  })
})

describe("replyQueue", () => {
  const people = [
    { waitingSince: { epochMilliseconds: 200 }, suggestionId: "draft" },
    { waitingSince: { epochMilliseconds: 100 }, suggestionId: null },
    { waitingSince: { epochMilliseconds: 300 }, suggestionId: null }
  ]
  it.each(
    [
      ["Oldest first", [100, 200, 300]],
      ["Newest first", [300, 200, 100]],
      ["With drafts", [200]],
      ["Without drafts", [100, 300]]
    ] as const
  )("%s", (order, expected) => {
    assert.deepStrictEqual(replyQueue(people, order).map((person) => person.waitingSince.epochMilliseconds), [
      ...expected
    ])
  })
})
