import { assert, describe, it } from "@effect/vitest"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { circleRank } from "@envoyos/tide-domain/people/Circles"
import { reciprocityLine } from "@envoyos/tide-domain/people/PeopleStats"
import { type FromAccount, type FromThem, waitingOf } from "@envoyos/tide-domain/people/Waiting"

const DAY = 86_400_000
const NOW = 30 * DAY
const post = (postId: string, daysAgo: number, conversationId = `c${postId}`): FromThem => ({
  postId: postId as XPostId,
  at: NOW - daysAgo * DAY,
  conversationId
})
const reply = (conversationId: string, daysAgo: number): FromAccount => ({ at: NOW - daysAgo * DAY, conversationId })

describe("waitingOf", () => {
  it.each<[string, ReadonlyArray<FromThem>, ReadonlyArray<FromAccount>, number | null, unknown]>([
    ["is the oldest unanswered reply within 7 days", [post("2", 1), post("1", 3)], [], null, {
      since: NOW - 3 * DAY,
      postId: "1"
    }],
    ["is null when the account replied in that conversation after it", [post("1", 3)], [reply("c1", 2)], null, null],
    ["still waits when the account replied in another conversation", [post("1", 3)], [reply("c9", 2)], null, {
      since: NOW - 3 * DAY,
      postId: "1"
    }],
    ["still waits when the account's reply came before it", [post("1", 3)], [reply("c1", 4)], null, {
      since: NOW - 3 * DAY,
      postId: "1"
    }],
    ["is null for a post 7 days old", [post("1", 7)], [], null, null],
    ["ignores posts before the owner's Done", [post("1", 3)], [], NOW - 2 * DAY, null],
    ["opens again for a post after the owner's Done", [post("1", 3), post("2", 1)], [], NOW - 2 * DAY, {
      since: NOW - DAY,
      postId: "2"
    }],
    ["is null with no posts from them", [], [], null, null]
  ])("%s", (_name, fromThem, fromAccount, doneAt, expected) => {
    assert.deepStrictEqual(waitingOf({ fromThem, fromAccount, doneAt, now: NOW }), expected)
  })
})

describe("reciprocityLine", () => {
  it.each([
    [0, 0, "No replies either way in 30 days"],
    [1, 0, "You replied once, they haven't replied"],
    [2, 8, "You replied twice, they replied 8 times"],
    [8, 2, "You replied 8 times, they replied twice"],
    [0, 1, "You haven't replied, they replied once"]
  ])("you %i, they %i", (yourReplies30d, theirReplies30d, expected) => {
    assert.strictEqual(reciprocityLine({ yourReplies30d, theirReplies30d }), expected)
  })
})

describe("circleRank", () => {
  it("ranks inner, team, peers, targets, then owner-made names, then none", () => {
    const circles = [null, "investors", "targets", "Peers", "team", "inner"]

    assert.deepStrictEqual(
      [...circles].sort((a, b) => circleRank(a) - circleRank(b)),
      ["inner", "team", "Peers", "targets", "investors", null]
    )
  })
})
