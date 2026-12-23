/**
 * Tests model price parsing, charging at context tiers and profiles during a catalog outage.
 */
import { assert, it } from "@effect/vitest"
import { charge } from "@envoyos/ai/budgets/Price"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { FetchHttpClient } from "effect/http"

import { catalogPrices, pricedProfile, pricesFrom, resolveProfile } from "../../src/modules/ai/Catalog.ts"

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

it.effect("allows disabled drafts during a catalog outage without enabling unpriced models", () =>
  Effect.gen(function*() {
    const config = {
      provider: "compatible",
      model: "custom",
      name: "writer",
      context: 1024,
      maxTokens: 100,
      modes: ["text"],
      apps: [],
      aliases: [],
      privacy: ["internal"],
      enabled: false,
      streaming: true
    } as const
    const offline = catalogPrices.pipe(
      Effect.provideService(FetchHttpClient.Fetch, () => Promise.resolve(new Response(null, { status: 503 })))
    )

    assert.deepStrictEqual(yield* resolveProfile(config, offline), config)
    const outage = yield* resolveProfile({ ...config, enabled: true }, offline).pipe(
      expectFailure({ _tag: "HttpClientError" })
    )
    assert.strictEqual(outage.reason._tag, "StatusCodeError")

    const price = { revision: 1, input: 1000, output: 3000 }
    const explicit = { ...config, enabled: true, pricing: price }
    assert.deepStrictEqual(yield* resolveProfile(explicit, offline), explicit)
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("prices a saved profile from the catalog, whatever price the payload carries", () =>
  Effect.gen(function*() {
    const entries = yield* pricesFrom({
      openai: {
        models: {
          small: { id: "small", modalities: { input: ["text"], output: ["text"] }, cost: { input: 0.1, output: 1 } }
        }
      }
    })
    const config = {
      provider: "openai",
      model: "small",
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

    // The previous model's catalog price, sent back after the owner switched the model.
    const stale = { revision: 3, expiresAt: 1, input: 9000000, output: 9000000 }
    const saved = yield* resolveProfile({ ...config, pricing: stale }, Effect.succeed(entries))
    assert.containsSubset(saved.pricing, { input: 100000, output: 1000000 })

    // A hand-set price does not override a model the catalog lists.
    const manual = yield* resolveProfile(
      { ...config, pricing: { revision: 1, input: 1, output: 1 } },
      Effect.succeed(entries)
    )
    assert.containsSubset(manual.pricing, { input: 100000, output: 1000000 })
  }).pipe(Effect.provide(FetchHttpClient.layer)))
