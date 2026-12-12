import { assert, describe, it } from "@effect/vitest"
import { isInList, listsOf, type PersonSignals } from "@envoyos/tide-domain/people/SmartLists"

const NOW = Date.UTC(2026, 11, 9)
const DAY = 86_400_000
const NOBODY: PersonSignals = {
  follows: false,
  followedBy: false,
  followers: 100,
  followersBefore: null,
  fromThem: { recent: 0, earlier: 0 },
  fromAccount: { recent: 0, earlier: 0 },
  read: 0,
  followedAt: null,
  unfollowedAt: null,
  inNiche: false
}

describe("isInList", () => {
  it.each(
    [
      ["innerCircle", "a mutual with 5 interactions recently", {
        follows: true,
        followedBy: true,
        fromThem: { recent: 3, earlier: 0 },
        fromAccount: { recent: 2, earlier: 0 }
      }, true],
      ["innerCircle", "a mutual with 4", {
        follows: true,
        followedBy: true,
        fromThem: { recent: 2, earlier: 0 },
        fromAccount: { recent: 2, earlier: 0 }
      }, false],
      ["innerCircle", "5 interactions, not mutual", {
        follows: true,
        fromThem: { recent: 3, earlier: 0 },
        fromAccount: { recent: 2, earlier: 0 }
      }, false],
      ["mutuals", "following each other", { follows: true, followedBy: true }, true],
      ["mutuals", "only followed by them", { followedBy: true }, false],
      ["readNotEngaged", "5 posts read, never engaged", { read: 5 }, true],
      ["readNotEngaged", "4 posts read", { read: 4 }, false],
      [
        "readNotEngaged",
        "5 read, one like from the account",
        { read: 5, fromAccount: { recent: 1, earlier: 0 } },
        false
      ],
      ["engagesUnanswered", "2 of theirs, none back", { fromThem: { recent: 2, earlier: 0 } }, true],
      ["engagesUnanswered", "1 of theirs", { fromThem: { recent: 1, earlier: 0 } }, false],
      ["engagesUnanswered", "2 of theirs, 1 back", {
        fromThem: { recent: 2, earlier: 0 },
        fromAccount: { recent: 1, earlier: 0 }
      }, false],
      ["goingCold", "3 earlier, none recently", {
        fromThem: { recent: 0, earlier: 2 },
        fromAccount: { recent: 0, earlier: 1 }
      }, true],
      ["goingCold", "2 earlier", { fromThem: { recent: 0, earlier: 2 } }, false],
      ["goingCold", "3 earlier, 1 recently", { fromThem: { recent: 1, earlier: 3 } }, false],
      ["newFollowers", "followed 7 days ago", { followedBy: true, followedAt: NOW - 7 * DAY }, true],
      ["newFollowers", "followed 8 days ago", { followedBy: true, followedAt: NOW - 8 * DAY }, false],
      ["newFollowers", "followed, then unfollowed", { followedBy: false, followedAt: NOW - DAY }, false],
      ["notableFollowers", "a follower with 5000 followers", { followedBy: true, followers: 5000 }, true],
      ["notableFollowers", "a follower with 4999", { followedBy: true, followers: 4999 }, false],
      [
        "notableFollowers",
        "a follower with 1000 in the niche",
        { followedBy: true, followers: 1000, inNiche: true },
        true
      ],
      [
        "notableFollowers",
        "a follower with 999 in the niche",
        { followedBy: true, followers: 999, inNiche: true },
        false
      ],
      ["notableFollowers", "5000 followers, not following", { followers: 5000 }, false],
      ["unfollowed", "unfollowed 30 days ago", { unfollowedAt: NOW - 30 * DAY }, true],
      ["unfollowed", "unfollowed 31 days ago", { unfollowedAt: NOW - 31 * DAY }, false],
      ["unfollowed", "unfollowed, then followed again", { followedBy: true, unfollowedAt: NOW - DAY }, false],
      ["rising", "1000 to 1100", { followers: 1100, followersBefore: 1000 }, true],
      ["rising", "1000 to 1099", { followers: 1099, followersBefore: 1000 }, false],
      ["rising", "500 to 599: 20% but under 100", { followers: 599, followersBefore: 500 }, false],
      ["rising", "not seen before", { followers: 9000, followersBefore: null }, false]
    ] as const
  )("%s, %s: %s", (list, _name, signals, expected) => {
    assert.strictEqual(isInList(list, { ...NOBODY, ...signals }, NOW), expected)
  })
})

describe("listsOf", () => {
  it("a mutual who just followed: mutuals and new followers", () => {
    const signals = { ...NOBODY, follows: true, followedBy: true, followedAt: NOW - DAY }

    assert.deepStrictEqual(listsOf(signals, NOW), ["mutuals", "newFollowers"])
  })

  it("nobody: no list", () => {
    assert.deepStrictEqual(listsOf(NOBODY, NOW), [])
  })
})
