import { assert, describe, it } from "@effect/vitest"
import { rangeOf } from "../../../src/archive/Ranges.ts"

// 15:30 in India (UTC+5:30, offset -330) on 11 December 2026.
const now = Date.UTC(2026, 11, 11, 10)
const IST = -330
const NO_CUSTOM = { from: null, to: null }

describe("rangeOf", () => {
  it("the last hour: the hour up to now", () => {
    assert.deepStrictEqual(rangeOf("hour", now, IST, NO_CUSTOM), { from: Date.UTC(2026, 11, 11, 9), to: now })
  })

  it("today: from local midnight", () => {
    assert.deepStrictEqual(rangeOf("today", now, IST, NO_CUSTOM), { from: Date.UTC(2026, 11, 10, 18, 30), to: now })
  })

  it("everything: from the start", () => {
    assert.deepStrictEqual(rangeOf("all", now, IST, NO_CUSTOM), { from: 0, to: now })
  })

  it("a custom range: to the end of its last minute", () => {
    const custom = { from: Date.UTC(2026, 11, 11, 8), to: Date.UTC(2026, 11, 11, 9, 30) }

    assert.deepStrictEqual(rangeOf("custom", now, IST, custom), {
      from: custom.from,
      to: Date.UTC(2026, 11, 11, 9, 30, 59, 999)
    })
  })

  it("a custom range ending before it starts: none", () => {
    const custom = { from: Date.UTC(2026, 11, 11, 9), to: Date.UTC(2026, 11, 11, 8) }

    assert.strictEqual(rangeOf("custom", now, IST, custom), undefined)
  })

  it("a custom range missing its end: none", () => {
    assert.strictEqual(rangeOf("custom", now, IST, { from: Date.UTC(2026, 11, 11, 8), to: null }), undefined)
  })
})
