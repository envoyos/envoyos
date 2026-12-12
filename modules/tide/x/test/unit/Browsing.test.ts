import { assert, describe, it } from "@effect/vitest"
import { BrowsingRecord } from "@envoyos/tide-domain/capture/Capture"
import type { XPostId } from "@envoyos/tide-domain/Ids"
import { clickOf, isNotInterested, sessionsOf, watchesOf } from "@envoyos/tide-x/Browsing"
import * as Schema from "effect/Schema"
import { recordsFixture } from "../utils/Fixtures.ts"

type UiRecord = Extract<BrowsingRecord, { readonly kind: "ui" }>

const ui = recordsFixture("ui").map((record) => Schema.decodeUnknownSync(BrowsingRecord)(record) as UiRecord)
const byAction = (action: string) => ui.find((record) => record.action.replace(/\d{6,}/g, "N") === action)!

describe("clickOf", () => {
  it.each(
    [
      ["tweetText", { kind: "openPost", postId: "2130361566247735634" }],
      ["link:internal", { kind: "openProfile", handle: "mhenrixon" }],
      ["tweetTextarea_0_label", { kind: "replyStarted", postId: "2130361566247735634" }],
      ["tweetButtonInline", { kind: "postSent", postId: "2130361566247735634" }],
      ["button:Share post", { kind: "shareOpened", postId: "2130361566247735634" }],
      ["menu:Copy link", { kind: "copyLink", postId: "2130361566247735634" }],
      ["menu:Not interested in this post", { kind: "menu", label: "Not interested in this post" }],
      ["AppTabBar_Notifications_Link", { kind: "navigate", label: "Notifications" }],
      ["tab:Mentions", { kind: "tab", label: "Mentions" }]
    ] as const
  )("%s, a real click: %j", (action, expected) => {
    const click = clickOf(byAction(action))

    assert.deepStrictEqual(
      Object.fromEntries(Object.keys(expected).map((key) => [key, click?.[key as keyof typeof click]])),
      expected
    )
  })

  it.each(["like", "bookmark", "N-follow", "N-unfollow", "confirmationSheetConfirm", "video:play", "tab:blur", "copy"])(
    "%s isn't a click tide keeps",
    (action) => {
      assert.strictEqual(clickOf(byAction(action)), undefined)
    }
  )

  it("a link out of X: where it went", () => {
    const click = clickOf({
      kind: "ui",
      action: "link:external",
      capturedAt: 0,
      viewerId: null,
      target: { href: "https://wedgie.dev/" },
      post: { id: "2130497188560326931" as never }
    })

    assert.deepStrictEqual(
      [click?.kind, click?.href, click?.postId],
      ["externalLink", "https://wedgie.dev/", "2130497188560326931"]
    )
  })
})

describe("clickOf, X's side bar", () => {
  it("a link to X's home: a move between pages, not a profile", () => {
    const click = clickOf({
      kind: "ui",
      action: "link:internal",
      capturedAt: 0,
      viewerId: null,
      target: { href: "https://x.com/home", label: "Home" }
    })

    assert.deepStrictEqual([click?.kind, click?.handle, click?.label], ["navigate", null, "Home"])
  })
})

describe("isNotInterested", () => {
  it("the menu item, a real click", () => {
    assert.isTrue(isNotInterested(byAction("menu:Not interested in this post")))
    assert.isFalse(isNotInterested(byAction("menu:Copy link")))
  })
})

describe("watchesOf", () => {
  it("the furthest point and the length, and an ended video reaches its end", () => {
    const at = (action: string, positionS: number) =>
      ({ kind: "ui", action, capturedAt: 0, viewerId: null, post: { id: "1" }, positionS, durationS: 30 }) as UiRecord

    const watches = watchesOf([at("video:play", 0), at("video:pause", 12), at("video:play", 12), at("video:ended", 29)])

    assert.deepStrictEqual(watches, [{ postId: "1" as XPostId, plays: 2, furthestS: 30, durationS: 30, ended: true }])
  })

  it("real records: each video watched once", () => {
    const watches = watchesOf(ui)

    assert.isTrue(watches.length > 0)
    assert.isTrue(watches.every((watch) => watch.plays >= 1 && watch.furthestS >= 0))
  })
})

describe("sessionsOf", () => {
  const minute = 60_000

  it("pages, reads and engagements counted, each post once", () => {
    const [session] = sessionsOf([
      { viewerId: "1", at: 0, page: true },
      { viewerId: "1", at: minute, read: "10" },
      { viewerId: "1", at: 2 * minute, read: "10" },
      { viewerId: "1", at: 3 * minute, read: "11", engaged: "11" },
      { viewerId: "1", at: 4 * minute, page: true }
    ])

    assert.deepStrictEqual(session, {
      viewerId: "1",
      start: 0,
      end: 4 * minute,
      pages: 2,
      read: ["10", "11"],
      engaged: ["11"]
    })
  })

  it("more than ten minutes idle starts a new session; exactly ten doesn't", () => {
    const sessions = sessionsOf([
      { viewerId: "1", at: 0 },
      { viewerId: "1", at: 10 * minute },
      { viewerId: "1", at: 20 * minute + 1 }
    ])

    assert.deepStrictEqual(sessions.map((session) => [session.start, session.end]), [
      [0, 10 * minute],
      [20 * minute + 1, 20 * minute + 1]
    ])
  })

  it("two accounts at once: a session each; signed out: none", () => {
    const sessions = sessionsOf([
      { viewerId: "1", at: 0 },
      { viewerId: "2", at: minute },
      { viewerId: null, at: 2 * minute }
    ])

    assert.deepStrictEqual(sessions.map((session) => session.viewerId), ["1", "2"])
  })
})
