import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { charge } from "@envoyos/ai/budgets/Price"
import { pricedProfile, pricesFrom } from "../../src/modules/ai/Catalog.ts"

it.effect("keeps provider-specific microdollar rates and skips incomplete model entries", () => Effect.gen(function*() {
  const base = {
    id: "writer",
    tool_call: true,
    structured_output: true,
    modalities: { input: ["text", "image"], output: ["text"] },
    limit: { context: 96000, output: 8000 }
  }
  const prices = yield* pricesFrom({
    anthropic: {
      models: {
        writer: { ...base, cost: { input: 2, output: 10, cache_read: 0.1 } },
        unpriced: { ...base, id: "unpriced" }
      }
    },
    google: {
      models: {
        small: { id: "small", modalities: { input: ["text"], output: ["text"] }, cost: { input: 0.1, output: 1 } }
      }
    },
    openai: {
      models: {
        writer: { ...base, cost: { input: 0.75, output: 4.5, cache_read: 0.075 } },
        broken: { ...base, id: "broken", cost: { input: -1, output: 1 } }
      }
    }
  })
  const capabilities = { tools: true, structured: true, vision: true, context: 96000, maxTokens: 8000 }
  assert.deepStrictEqual(prices, [
    { vision: false, provider: "google", model: "small", input: 100000, output: 1000000 },
    { ...capabilities, provider: "anthropic", model: "writer", input: 2000000, output: 10000000, cached: 100000 },
    { ...capabilities, provider: "openai", model: "writer", input: 750000, output: 4500000, cached: 75000 }
  ])
}))

it.effect("charges cached reads, writes and reasoning at the applicable context tier", () => Effect.gen(function*() {
  const model = {
    id: "example",
    modalities: { input: ["text"], output: ["text"] },
    cost: {
      input: 1,
      output: 2,
      tiers: [{
        tier: { type: "context", size: 100 },
        input: 2,
        output: 4,
        cache_read: 0.5,
        cache_write: 3,
        reasoning: 6
      }]
    }
  }
  const entries = yield* pricesFrom({ "cloudflare-workers-ai": { models: { example: model } } })
  const config = {
    provider: "cloudflare",
    model: "example",
    name: "writer",
    context: 1024,
    maxTokens: 100,
    modes: ["text"],
    apps: [],
    aliases: [],
    privacy: ["internal"],
    enabled: true,
    streaming: true
  } as const
  const pricing = pricedProfile(config, entries).pricing!
  const counts = { input: 100, output: 10, cached: 10, cacheWrite: 5, reasoning: 2, tools: 0 }
  assert.strictEqual(yield* charge(pricing, counts), 120)
  assert.strictEqual(yield* charge(pricing, { ...counts, input: 101 }), 236)
  assert.isUndefined(pricedProfile({ ...config, provider: "compatible", model: "unknown" }, entries).pricing)
  assert.isUndefined(
    pricedProfile({ ...config, provider: "compatible" }, [...entries, { ...entries[0]!, provider: "openai" }]).pricing
  )
}))
