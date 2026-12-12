import { assert, describe, it } from "@effect/vitest"
import type { ActivityItem } from "@envoyos/tide-domain/activity/Activity"
import type { PostCard } from "@envoyos/tide-domain/library/PostCard"
import * as DateTime from "effect/DateTime"

import { activityDetail, activityTitle } from "../../../../src/tide/activity/activity-words.ts"

const AT = DateTime.makeUnsafe("2026-12-10T12:00:00Z")
// Only the author's handle is read from a post here.
const BY_MIRA = { author: { handle: "mira_builds" } } as unknown as PostCard

describe("activityTitle", () => {
  it.each<[string, ActivityItem, string]>([
    [
      "a like names the author",
      { kind: "action", at: AT, action: "like", post: BY_MIRA, person: null, text: null },
      "Liked a post by @mira_builds"
    ],
    ["a reply names who it answers", {
      kind: "action",
      at: AT,
      action: "reply",
      post: BY_MIRA,
      person: null,
      text: "Agreed"
    }, "Replied to @mira_builds"],
    [
      "a post of the account's own",
      { kind: "action", at: AT, action: "post", post: null, person: null, text: "Hello" },
      "Posted"
    ],
    ["a follow names the person", {
      kind: "action",
      at: AT,
      action: "follow",
      post: null,
      person: { handle: "theo_ts" } as never,
      text: null
    }, "Followed @theo_ts"],
    ["a post tide never saw the author of", {
      kind: "action",
      at: AT,
      action: "like",
      post: null,
      person: null,
      text: null
    }, "Liked a post by someone"],
    ["a read", { kind: "read", at: AT, dwellMs: 42_000, post: BY_MIRA }, "Read a post by @mira_builds"],
    ["a link opened, by its host", {
      kind: "click",
      at: AT,
      click: "externalLink",
      post: null,
      href: "https://www.effect.website/docs",
      label: null
    }, "Opened effect.website"],
    ["a profile opened, by its handle", {
      kind: "click",
      at: AT,
      click: "openProfile",
      post: null,
      href: "https://x.com/mira_builds",
      label: "Mira"
    }, "Opened @mira_builds's profile"],
    ["X's home kept as a profile by an older capture: a move", {
      kind: "click",
      at: AT,
      click: "openProfile",
      post: null,
      href: "https://x.com/home",
      label: "Home"
    }, "Went to Home"],
    ["a search, quoted", { kind: "search", at: AT, query: "effect schema", product: null }, "Searched “effect schema”"],
    [
      "a video",
      { kind: "video", at: AT, post: BY_MIRA, plays: 1, furthestS: 12, durationS: 65, ended: false },
      "Watched a video by @mira_builds"
    ]
  ])("%s", (_, item, expected) => {
    assert.strictEqual(activityTitle(item), expected)
  })
})

describe("activityDetail", () => {
  it.each<[string, ActivityItem, string | null]>([
    ["how long a post was read", { kind: "read", at: AT, dwellMs: 42_400, post: null }, "42 seconds"],
    ["a read under a second counts as one", { kind: "read", at: AT, dwellMs: 300, post: null }, "1 second"],
    ["how far a video was watched", {
      kind: "video",
      at: AT,
      post: null,
      plays: 1,
      furthestS: 12,
      durationS: 65,
      ended: false
    }, "0:12 of 1:05"],
    ["a video of unknown length", {
      kind: "video",
      at: AT,
      post: null,
      plays: 1,
      furthestS: 12,
      durationS: null,
      ended: false
    }, "0:12"],
    ["a video watched to the end", {
      kind: "video",
      at: AT,
      post: null,
      plays: 2,
      furthestS: 65,
      durationS: 65,
      ended: true
    }, "To the end"],
    ["nothing for a search", { kind: "search", at: AT, query: "effect", product: null }, null]
  ])("%s", (_, item, expected) => {
    assert.strictEqual(activityDetail(item), expected)
  })
})
