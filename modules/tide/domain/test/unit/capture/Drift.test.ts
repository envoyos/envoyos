import { assert, describe, it } from "@effect/vitest"
import { driftOf } from "@envoyos/tide-domain/capture/Drift"
import * as DateTime from "effect/DateTime"

const at = (hour: number) => DateTime.makeUnsafe(Date.UTC(2026, 11, 11, hour))

describe("driftOf", () => {
  it("no parses: nothing", () => {
    assert.deepStrictEqual(driftOf([]), [])
  })

  it("a capture parsed clean: not broken, no streak", () => {
    assert.deepStrictEqual(
      driftOf([{ operation: "HomeTimeline", at: at(8), items: 50, failures: 0, firstFailure: null }]),
      [{
        operation: "HomeTimeline",
        broken: false,
        failed: 0,
        total: 50,
        firstFailure: null,
        since: null,
        streak: 0,
        lastAt: at(8)
      }]
    )
  })

  it("a fifth of the latest capture's items failing: broken", () => {
    assert.deepStrictEqual(
      driftOf([{ operation: "HomeTimeline", at: at(8), items: 50, failures: 10, firstFailure: "no author" }]),
      [{
        operation: "HomeTimeline",
        broken: true,
        failed: 10,
        total: 50,
        firstFailure: "no author",
        since: at(8),
        streak: 1,
        lastAt: at(8)
      }]
    )
  })

  it("just under a fifth failing, once: not broken", () => {
    const [drift] = driftOf([{ operation: "HomeTimeline", at: at(8), items: 51, failures: 10, firstFailure: "x" }])

    assert.deepStrictEqual([drift?.broken, drift?.streak], [false, 1])
  })

  it("a few failures in three captures in a row: broken since the first of them", () => {
    const [drift] = driftOf([
      { operation: "TweetDetail", at: at(10), items: 100, failures: 1, firstFailure: "third" },
      { operation: "TweetDetail", at: at(8), items: 100, failures: 1, firstFailure: "first" },
      { operation: "TweetDetail", at: at(9), items: 100, failures: 2, firstFailure: "second" }
    ])

    assert.deepStrictEqual([drift?.broken, drift?.streak, drift?.since, drift?.firstFailure], [true, 3, at(8), "third"])
  })

  it("a clean capture between failing ones: the streak starts after it", () => {
    const [drift] = driftOf([
      { operation: "TweetDetail", at: at(8), items: 100, failures: 1, firstFailure: "a" },
      { operation: "TweetDetail", at: at(9), items: 100, failures: 0, firstFailure: null },
      { operation: "TweetDetail", at: at(10), items: 100, failures: 1, firstFailure: "b" }
    ])

    assert.deepStrictEqual([drift?.broken, drift?.streak, drift?.since], [false, 1, at(10)])
  })

  it("failing before and clean in the latest capture: read again, not broken", () => {
    const [drift] = driftOf([
      { operation: "HomeTimeline", at: at(8), items: 10, failures: 10, firstFailure: "a" },
      { operation: "HomeTimeline", at: at(9), items: 10, failures: 0, firstFailure: null }
    ])

    assert.deepStrictEqual([drift?.broken, drift?.failed, drift?.streak], [false, 0, 0])
  })

  it("two operations: each on its own, by name", () => {
    assert.deepStrictEqual(
      driftOf([
        { operation: "b", at: at(8), items: 1, failures: 1, firstFailure: "x" },
        { operation: "a", at: at(8), items: 1, failures: 0, firstFailure: null }
      ]).map((drift) => [drift.operation, drift.broken]),
      [["a", false], ["b", true]]
    )
  })
})
