import { assert, describe, it } from "@effect/vitest"
import type { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { notificationsOf } from "@envoyos/tide-x/Notifications"
import * as DateTime from "effect/DateTime"
import { responseFixture } from "../utils/Fixtures.ts"

describe("notificationsOf", () => {
  it("a real response: each notification's kind, words, people and posts", () => {
    const notifications = notificationsOf(responseFixture("NotificationsTimeline"))

    assert.deepStrictEqual(
      notifications.map((notification) => [
        notification.kind,
        notification.message,
        notification.actorIds.length,
        notification.postIds.length
      ]),
      [
        ["account", "Your blue checkmark is here!", 1, 0],
        ["recommendation", "Kalshi", 1, 1],
        ["like", "happysingh.eth and gungroyp liked your repost", 2, 1],
        ["recommendation", "Totjsr", 1, 1]
      ]
    )
  })

  it("a like: its id, link, time, the people and the post", () => {
    const like = notificationsOf(responseFixture("NotificationsTimeline")).find((notification) =>
      notification.kind === "like"
    )

    assert.deepStrictEqual(
      { url: like?.url, at: like?.at, postIds: like?.postIds },
      {
        url: "https://twitter.com/namera_ai/status/2129918212540129564",
        at: DateTime.makeUnsafe("2026-12-07T17:24:32.267Z"),
        postIds: ["2129918212540129564"]
      }
    )
  })

  it("X's current shape: the id from its entry, its icon, link, people and post", () => {
    const like = notificationsOf(responseFixture("NotificationsTimeline", 1, "current")).find((notification) =>
      notification.kind === "like"
    )

    assert.deepStrictEqual(like, {
      id: "EXNPCSuXYAAAAAABYinMQGM0WasfRNUN0dA",
      kind: "like",
      icon: "heart_icon",
      message: "Diksha Nanduri liked 4 of your posts",
      url: "/2/notifications/view/EXNPCSuXYAAAAAABYinMQGM0WasfRNUN0dA.json",
      at: DateTime.makeUnsafe("2026-12-10T23:06:23.668Z"),
      actorIds: ["1038811140380401666" as XUserId],
      postIds: ["2130980948976255209" as XPostId]
    })
  })

  it.each([
    ["heart_icon", "like"],
    ["retweet_icon", "repost"],
    ["person_icon", "follow"],
    ["recommendation_icon", "recommendation"],
    ["verified_notable_icon", "account"],
    ["something_new_icon", "other"]
  ])("%s: %s", (icon, kind) => {
    const [notification] = notificationsOf({
      __typename: "TimelineNotification",
      id: "n1",
      notification_icon: icon,
      timestamp_ms: "1796800000000",
      template: { from_users: [], target_objects: [] }
    })

    assert.strictEqual(notification?.kind, kind)
  })

  it("a notification without a time: left out", () => {
    assert.deepStrictEqual(
      notificationsOf({ __typename: "TimelineNotification", id: "n1", notification_icon: "heart_icon" }),
      []
    )
  })
})
