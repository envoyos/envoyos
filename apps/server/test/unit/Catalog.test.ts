import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { pricesFrom } from "../../src/modules/ai/Catalog.ts"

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
  assert.deepStrictEqual(prices, [
    { provider: "google", model: "small", input: 100000, output: 1000000 },
    { provider: "anthropic", model: "writer", input: 2000000, output: 10000000, cached: 100000 },
    { provider: "openai", model: "writer", input: 750000, output: 4500000, cached: 75000 }
  ])
}))
