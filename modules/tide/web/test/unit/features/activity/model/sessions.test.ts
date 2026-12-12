import { assert, describe, it } from "@effect/vitest"
import { type ActivityItem, BrowsingSession } from "@envoyos/tide-domain/activity/Activity"
import * as DateTime from "effect/DateTime"
import {
  clickRuns,
  dayLabel,
  groupBySession,
  timelineLines
} from "../../../../../src/features/activity/model/sessions.ts"

const MINUTE = 60_000
// Tuesday 8 December 2026, 12:00 UTC.
const NOON = Date.UTC(2026, 11, 8, 12)

const session = new BrowsingSession({
  startedAt: DateTime.makeUnsafe(NOON - 30 * MINUTE),
  endedAt: DateTime.makeUnsafe(NOON),
  pages: 3,
  read: 4,
  engaged: 1,
  style: "reading",
  engagedShare: 0.25
})
const searchAt = (at: number, query: string): ActivityItem => ({
  kind: "search",
  at: DateTime.makeUnsafe(at),
  query,
  product: null
})
const inside = searchAt(NOON - 10 * MINUTE, "inside")
const edge = searchAt(NOON + 30_000, "a moment after")
const later = searchAt(NOON + 2 * 60 * MINUTE, "later")

describe("groupBySession", () => {
  it("items in a session's time: one group under it", () => {
    assert.deepStrictEqual(groupBySession([edge, inside], [session]), [
      { key: `session-${NOON - 30 * MINUTE}`, session, items: [edge, inside] }
    ])
  })

  it("an item outside every session: a group of its own", () => {
    assert.deepStrictEqual(groupBySession([later, inside], [session]), [
      { key: `loose-${NOON + 2 * 60 * MINUTE}`, session: null, items: [later] },
      { key: `session-${NOON - 30 * MINUTE}`, session, items: [inside] }
    ])
  })

  it("no items: no groups", () => {
    assert.deepStrictEqual(groupBySession([], [session]), [])
  })
})

describe("dayLabel", () => {
  it.each(
    [
      ["the same day", NOON - 60 * MINUTE, "Today"],
      ["the day before", NOON - 24 * 60 * MINUTE, "Yesterday"],
      ["earlier", NOON - 3 * 24 * 60 * MINUTE, "Saturday 5 December"]
    ] as const
  )("%s: %s", (_, at, expected) => {
    assert.strictEqual(dayLabel(at, NOON, "UTC"), expected)
  })

  it("counts days in the user's time zone: 19:00 UTC on the 7th is already the 8th in Kolkata", () => {
    assert.strictEqual(dayLabel(Date.UTC(2026, 11, 7, 19), NOON, "Asia/Kolkata"), "Today")
  })
})

describe("timelineLines", () => {
  it("a day's heading once, before its first group", () => {
    const loose = { key: "loose", session: null, items: [later] }
    const read = { key: "read", session, items: [inside] }
    assert.deepStrictEqual(timelineLines([loose, read], NOON + 3 * 60 * MINUTE, "UTC"), [
      { _tag: "Day", key: "day-Today", label: "Today" },
      { _tag: "Session", key: "loose", group: loose },
      { _tag: "Session", key: "read", group: read }
    ])
  })

  it("a new heading where the day changes", () => {
    const yesterday = { key: "old", session: null, items: [searchAt(NOON - 24 * 60 * MINUTE, "old")] }
    const today = { key: "new", session: null, items: [inside] }
    assert.deepStrictEqual(timelineLines([today, yesterday], NOON, "UTC"), [
      { _tag: "Day", key: "day-Today", label: "Today" },
      { _tag: "Session", key: "new", group: today },
      { _tag: "Day", key: "day-Yesterday", label: "Yesterday" },
      { _tag: "Session", key: "old", group: yesterday }
    ])
  })
})

describe("clickRuns", () => {
  it("folds consecutive clicks within a minute but keeps other targets and older visits separate", () => {
    const home = {
      kind: "click",
      click: "navigate",
      at: DateTime.makeUnsafe(NOON),
      post: null,
      href: null,
      label: "Home"
    } as const
    const repeat = { ...home, at: DateTime.makeUnsafe(NOON - MINUTE) }
    const earlier = { ...home, at: DateTime.makeUnsafe(NOON - MINUTE - 1) }
    const explore = { ...earlier, label: "Explore" }
    assert.deepStrictEqual(clickRuns([home, repeat, earlier, explore, inside, inside]), [
      { first: home, repeats: [repeat] },
      { first: earlier, repeats: [] },
      { first: explore, repeats: [] },
      { first: inside, repeats: [] },
      { first: inside, repeats: [] }
    ])
  })
})
