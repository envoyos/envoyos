import { assert, describe, it } from "@effect/vitest"
import { allOf, type Counts, NO_COUNTS, todayOf } from "../../../src/shared/Counts.ts"

// 10:30 UTC on 11 December 2026, in UTC: the day began 630 minutes ago.
const now = Date.UTC(2026, 11, 11, 10, 30, 20)
const window = { dayStart: Date.UTC(2026, 11, 11), now }
const minuteOf = (at: number) => Math.floor(at / 60_000)
const counts = (changes: Partial<Counts>): Counts => ({ ...NO_COUNTS, ...changes })
const hourWith = (entries: Record<number, number>) => Array.from({ length: 60 }, (_, index) => entries[index] ?? 0)

describe("todayOf", () => {
  it("one account's minutes today: added up, and the last hour's records by minute", () => {
    const minutes = [
      { minute: minuteOf(Date.UTC(2026, 11, 11, 8)), viewerId: "42", counts: counts({ records: 5, posts: 20 }) },
      { minute: minuteOf(Date.UTC(2026, 11, 11, 10, 0)), viewerId: "42", counts: counts({ records: 2, posts: 3 }) },
      { minute: minuteOf(Date.UTC(2026, 11, 11, 10, 30)), viewerId: "42", counts: counts({ records: 1, seen: 4 }) }
    ]

    const viewers = new Map([["42", {
      handle: "sample123",
      avatarUrl: "https://pbs.twimg.com/profile_images/1/a.jpg"
    }]])

    assert.deepStrictEqual(todayOf(minutes, viewers, window), [
      {
        viewerId: "42",
        handle: "sample123",
        avatarUrl: "https://pbs.twimg.com/profile_images/1/a.jpg",
        counts: counts({ records: 8, posts: 23, seen: 4 }),
        lastHour: hourWith({ 29: 2, 59: 1 })
      }
    ])
  })

  it("two accounts: the one that captured more first, a signed-out one without a handle", () => {
    const at = minuteOf(Date.UTC(2026, 11, 11, 9))
    const minutes = [
      { minute: at, viewerId: null, counts: counts({ records: 1 }) },
      { minute: at, viewerId: "7", counts: counts({ records: 3 }) }
    ]

    assert.deepStrictEqual(todayOf(minutes, new Map(), window).map(({ handle, viewerId }) => ({ viewerId, handle })), [
      { viewerId: "7", handle: null },
      { viewerId: null, handle: null }
    ])
  })

  it("just after midnight: yesterday's last minutes in the hour, not in today's counts", () => {
    const early = { dayStart: Date.UTC(2026, 11, 11), now: Date.UTC(2026, 11, 11, 0, 10) }
    const minutes = [
      { minute: minuteOf(Date.UTC(2026, 11, 10, 23, 50)), viewerId: "42", counts: counts({ records: 4, posts: 9 }) }
    ]

    assert.deepStrictEqual(todayOf(minutes, new Map(), early), [
      { viewerId: "42", handle: null, avatarUrl: null, counts: NO_COUNTS, lastHour: hourWith({ 39: 4 }) }
    ])
  })

  it("yesterday, outside the hour: nothing", () => {
    const minutes = [{ minute: minuteOf(Date.UTC(2026, 11, 10, 22)), viewerId: "42", counts: counts({ records: 4 }) }]

    assert.deepStrictEqual(todayOf(minutes, new Map(), window), [])
  })
})

describe("allOf", () => {
  it("two accounts: their counts and their minutes added up", () => {
    const accounts = [
      {
        viewerId: "42",
        handle: null,
        avatarUrl: null,
        counts: counts({ records: 3, posts: 2 }),
        lastHour: hourWith({ 0: 1, 59: 2 })
      },
      {
        viewerId: "7",
        handle: null,
        avatarUrl: null,
        counts: counts({ records: 1, people: 5 }),
        lastHour: hourWith({ 59: 1 })
      }
    ]

    assert.deepStrictEqual(allOf(accounts), {
      counts: counts({ records: 4, posts: 2, people: 5 }),
      lastHour: hourWith({ 0: 1, 59: 3 })
    })
  })
})
