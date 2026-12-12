import { assert, describe, it } from "@effect/vitest"
import { batchSize, isWanted, retryDelay } from "../../../src/background/Batches.ts"
import { DEFAULT_SETTINGS } from "../../../src/shared/Settings.ts"

describe("isWanted", () => {
  const home = { kind: "response", operation: "HomeTimeline", method: "GET", status: 200, body: "{}" } as const
  const analytics = { ...home, operation: "contentPageQuery" }
  const nav = { kind: "nav", url: "https://x.com/home", how: "load" } as const

  it("a feed, by default: kept", () => {
    assert.isTrue(isWanted(home, DEFAULT_SETTINGS))
  })

  it("anything while paused: not kept", () => {
    assert.isFalse(isWanted(home, { ...DEFAULT_SETTINGS, paused: true }))
  })

  it("a page opened, with the interface off: not kept", () => {
    assert.isFalse(isWanted(nav, { ...DEFAULT_SETTINGS, captureInterface: false }))
  })

  it("an analytics page, with analytics off: not kept", () => {
    assert.isFalse(isWanted(analytics, { ...DEFAULT_SETTINGS, captureAnalytics: false }))
  })

  it("a feed, with analytics and the interface off: kept", () => {
    assert.isTrue(isWanted(home, { ...DEFAULT_SETTINGS, captureAnalytics: false, captureInterface: false }))
  })
})

describe("batchSize", () => {
  it("records within both limits: all of them", () => {
    assert.strictEqual(batchSize([10, 20, 30], { records: 5, bytes: 100 }), 3)
  })

  it("more records than the limit: up to the limit", () => {
    assert.strictEqual(batchSize([1, 1, 1, 1], { records: 2, bytes: 100 }), 2)
  })

  it("more bytes than the limit: those that fit", () => {
    assert.strictEqual(batchSize([40, 40, 40], { records: 5, bytes: 100 }), 2)
  })

  it("a first record larger than the limit: it alone", () => {
    assert.strictEqual(batchSize([500, 10], { records: 5, bytes: 100 }), 1)
  })

  it("nothing queued: none", () => {
    assert.strictEqual(batchSize([], { records: 5, bytes: 100 }), 0)
  })
})

describe("retryDelay", () => {
  it.each([
    [1, 0, 15_000],
    [1, 0.999_999, 30_000],
    [2, 0, 30_000],
    [3, 0, 60_000],
    [7, 0, 900_000],
    [8, 0, 900_000],
    [20, 0.5, 1_350_000]
  ])("after %i failures, random %d: %i ms", (failures, random, delay) => {
    assert.strictEqual(retryDelay(failures, random), delay)
  })
})
