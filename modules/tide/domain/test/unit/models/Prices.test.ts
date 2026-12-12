import { assert, describe, it } from "@effect/vitest"
import { costMicros, type TokenUsage } from "@envoyos/tide-domain/models/Prices"

const usage = (input: Partial<TokenUsage>): TokenUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  ...input
})

describe("costMicros", () => {
  it("prices Sonnet input, output and cache reads", () => {
    assert.strictEqual(
      costMicros("claude-sonnet-5-5", usage({ inputTokens: 1000, outputTokens: 500, cacheReadTokens: 10_000 }), "1h"),
      8_000
    )
  })

  it("prices a 1-hour cache write at twice the input", () => {
    assert.strictEqual(costMicros("claude-sonnet-5-5", usage({ cacheWriteTokens: 1000 }), "1h"), 4_000)
  })

  it("prices a 5-minute cache write at 1.25 times the input", () => {
    assert.strictEqual(costMicros("claude-sonnet-5-5", usage({ cacheWriteTokens: 1000 }), "5m"), 2_500)
  })

  it("prices Haiku at its short-prompt rates up to 100,000 tokens", () => {
    assert.strictEqual(
      costMicros("claude-haiku-5-5", usage({ inputTokens: 100_000, outputTokens: 1000 }), "5m"),
      10_500
    )
  })

  it("prices Haiku at its long-prompt rates above 100,000 tokens", () => {
    assert.strictEqual(
      costMicros("claude-haiku-5-5", usage({ inputTokens: 100_001, outputTokens: 1000 }), "5m"),
      52_501
    )
  })

  it("prices an unknown model as Sonnet", () => {
    assert.strictEqual(costMicros("claude-next", usage({ inputTokens: 1000 }), "5m"), 2_000)
  })

  it("rounds a fraction of a micro-dollar up", () => {
    assert.strictEqual(costMicros("claude-haiku-5-5", usage({ inputTokens: 1 }), "5m"), 1)
  })
})
