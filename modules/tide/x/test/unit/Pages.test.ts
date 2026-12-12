import { assert, describe, it } from "@effect/vitest"
import { isPrivatePage, pageKindOf } from "@envoyos/tide-x/Pages"

describe("isPrivatePage", () => {
  it.each(
    [
      ["/messages", true],
      ["/messages/123-456", true],
      ["/i/chat/1", true],
      ["/settings/account", true],
      ["/i/flow/login", true],
      ["/i/premium_sign_up", true],
      ["/i/premium", true],
      ["/i/money/send", true],
      ["/home", false],
      ["/accountant", false],
      ["/envoy1084", false]
    ] as const
  )("%s: %s", (path, expected) => {
    assert.strictEqual(isPrivatePage(path), expected)
  })
})

describe("pageKindOf", () => {
  it.each(
    [
      ["/", "home"],
      ["/home", "home"],
      ["/explore/tabs/news", "explore"],
      ["/search", "search"],
      ["/notifications/mentions", "notifications"],
      ["/envoy1084/status/1", "post"],
      ["/i/bookmarks", "bookmarks"],
      ["/i/history/likes", "likes"],
      ["/i/account_analytics/content", "analytics"],
      ["/i/jf/creators/studio", "creatorStudio"],
      ["/compose/articles", "articles"],
      ["/envoy1084", "profile"],
      ["/envoy1084/with_replies", "profile"],
      ["/messages/1-2", null],
      ["/settings/account", null],
      ["/i/keyboard_shortcuts", null],
      ["/tos", null]
    ] as const
  )("%s: %s", (path, expected) => {
    assert.strictEqual(pageKindOf(path), expected)
  })
})
