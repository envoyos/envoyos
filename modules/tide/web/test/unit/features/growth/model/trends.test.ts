import { assert, describe, it } from "@effect/vitest"
import { TrendSeen } from "@envoyos/tide-domain/feeds/Feeds"
import * as DateTime from "effect/DateTime"
import { lanesOf, ticksOf } from "../../../../../src/features/growth/model/trends.ts"

const HOUR = 3_600_000
const NOW = Date.UTC(2026, 11, 10, 24, 0)

describe("lanesOf", () => {
  it("earliest first, clamped to the day, with its times", () => {
    const trends = [
      new TrendSeen({
        name: "Late",
        context: null,
        promoted: true,
        firstSeenAt: DateTime.makeUnsafe(NOW - 6 * HOUR),
        lastSeenAt: DateTime.makeUnsafe(NOW),
        bestPosition: 1,
        times: 3
      }),
      new TrendSeen({
        name: "Early",
        context: "Technology",
        promoted: false,
        firstSeenAt: DateTime.makeUnsafe(NOW - 30 * HOUR),
        lastSeenAt: DateTime.makeUnsafe(NOW - 12 * HOUR),
        bestPosition: 2,
        times: 8
      })
    ]
    assert.deepStrictEqual(lanesOf(trends, NOW, 1, "UTC"), [
      {
        key: "Early",
        name: "Early",
        context: "Technology",
        promoted: false,
        from: 0,
        to: 0.5,
        when: "18:00 to 12:00",
        bestPosition: 2,
        times: 8
      },
      {
        key: "Late",
        name: "Late",
        context: null,
        promoted: true,
        from: 0.75,
        to: 1,
        when: "18:00 to 00:00",
        bestPosition: 1,
        times: 3
      }
    ])
  })
})

describe("ticksOf", () => {
  it("a day: its start, thirds and now", () => {
    assert.deepStrictEqual(ticksOf(NOW, 1, "UTC"), [
      { at: 0, label: "00:00" },
      { at: 1 / 3, label: "08:00" },
      { at: 2 / 3, label: "16:00" },
      { at: 1, label: "Now" }
    ])
  })
})
