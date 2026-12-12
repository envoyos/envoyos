import { assert, describe, it } from "@effect/vitest"
import { AccountId } from "@envoyos/tide-domain/Ids"
import * as DateTime from "effect/DateTime"
import {
  authorOf,
  filtersOn,
  searchQuery,
  withSearch,
  wordsOf
} from "../../../../../src/features/library/model/search.ts"

const MINE = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h1")
const WORK = AccountId.make("account_01jf8zq3m27ab8c4d5e6f7g8h2")
const NOW = Date.UTC(2026, 11, 10, 12)

describe("authorOf", () => {
  it.each(
    [
      ["a handle", "anabuilds", "anabuilds"],
      ["with its @ and spaces", "  @anabuilds ", "anabuilds"],
      ["blank", "  @ ", undefined]
    ] as const
  )("%s", (_, typed, expected) => {
    assert.strictEqual(authorOf(typed), expected)
  })
})

describe("wordsOf", () => {
  it("trims the words", () => {
    assert.strictEqual(wordsOf("  churn calls "), "churn calls")
  })

  it("blank is no words", () => {
    assert.strictEqual(wordsOf("   "), undefined)
  })

  it("cuts at 200 characters, as the API takes", () => {
    assert.strictEqual(wordsOf("a".repeat(250))?.length, 200)
  })
})

describe("searchQuery", () => {
  it("no search: an empty query", () => {
    assert.deepStrictEqual(searchQuery({}, NOW, undefined), {})
  })

  it("every filter, as the API names them", () => {
    assert.deepStrictEqual(
      searchQuery(
        {
          q: " churn ",
          account: MINE,
          author: "@ana",
          since: "week",
          media: "photo",
          likes: 100,
          did: "liked",
          surface: "forYou"
        },
        NOW,
        undefined
      ),
      {
        q: "churn",
        account: MINE,
        author: "ana",
        from: DateTime.makeUnsafe(NOW - 7 * 86_400_000),
        media: "photo",
        minLikes: 100,
        did: "liked",
        surface: "forYou"
      }
    )
  })

  it("the account scoped in the sidebar wins over the filter", () => {
    assert.deepStrictEqual(searchQuery({ account: MINE }, NOW, WORK), { account: WORK })
  })

  it.each(
    [["day", 1], ["month", 30], ["quarter", 91]] as const
  )("posted in the past %s", (since, days) => {
    assert.deepStrictEqual(searchQuery({ since }, NOW, undefined), {
      from: DateTime.makeUnsafe(NOW - days * 86_400_000)
    })
  })
})

describe("withSearch", () => {
  it("adds a filter beside the others", () => {
    assert.deepStrictEqual(withSearch({ q: "churn" }, { media: "video" }), { q: "churn", media: "video" })
  })

  it("leaves out what is cleared or blank", () => {
    assert.deepStrictEqual(withSearch({ q: "churn", media: "video" }, { q: "", media: undefined }), {})
  })
})

describe("filtersOn", () => {
  it("counts the filters, not the words", () => {
    assert.strictEqual(filtersOn({ q: "churn", media: "any", did: "read" }), 2)
  })

  it("none on", () => {
    assert.strictEqual(filtersOn({ q: "churn" }), 0)
  })
})
