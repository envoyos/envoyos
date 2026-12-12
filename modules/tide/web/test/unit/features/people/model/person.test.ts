import { assert, describe, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { exchangesLine, followerPoints } from "../../../../../src/features/people/model/person.ts"

const HOUR = 3_600_000
const NOW = Date.UTC(2026, 11, 10, 12)

describe("exchangesLine", () => {
  it("everything that happened, in a line", () => {
    const person = { fromThem: 4, fromAccount: 2, read: 7, lastInteractionAt: DateTime.makeUnsafe(NOW - 3 * HOUR) }
    assert.strictEqual(
      exchangesLine(person, NOW),
      "Engaged with you 4 times, you twice, read 7 of their posts, last 3 hours ago"
    )
  })

  it("only the account engaged", () => {
    const person = { fromThem: 0, fromAccount: 1, read: 0, lastInteractionAt: null }
    assert.strictEqual(exchangesLine(person, NOW), "You engaged once")
  })

  it("only read", () => {
    const person = { fromThem: 0, fromAccount: 0, read: 5, lastInteractionAt: null }
    assert.strictEqual(exchangesLine(person, NOW), "Read 5 of their posts")
  })

  it("names the last interaction when the recent counts are zero", () => {
    const person = {
      fromThem: 0,
      fromAccount: 0,
      read: 0,
      lastInteractionAt: DateTime.makeUnsafe(NOW - 25 * 24 * HOUR)
    }
    assert.strictEqual(exchangesLine(person, NOW), "Last interaction 25 days ago")
  })

  it("nothing at all: no line", () => {
    assert.strictEqual(exchangesLine({ fromThem: 0, fromAccount: 0, read: 0, lastInteractionAt: null }, NOW), null)
  })
})

describe("followerPoints", () => {
  it("oldest first, dated in the user's time zone", () => {
    const history = [
      { at: DateTime.makeUnsafe(Date.UTC(2026, 11, 8, 20)), followers: 120, following: 1, posts: 1 },
      { at: DateTime.makeUnsafe(Date.UTC(2026, 11, 1, 20)), followers: 100, following: 1, posts: 1 }
    ]
    assert.deepStrictEqual(followerPoints(history, "Asia/Kolkata"), [
      { value: 100, label: "Wed 2 Dec", tick: "2 Dec" },
      { value: 120, label: "Wed 9 Dec", tick: "9 Dec" }
    ])
  })
})
