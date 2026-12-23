/**
 * Price AI profiles from the public models.dev catalog, converted once to microdollars per token.
 * @stability unstable
 * @since 0.0.1
 */
import { AIError } from "@envoyos/ai/Errors"
import { CatalogEntry, catalogModel } from "@envoyos/protocol/ai/Catalog"
import type { Profile } from "@envoyos/protocol/ai/Profiles"
import { Clock, Effect, Schema } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

const provider = Schema.Struct({ models: Schema.Record(Schema.String, Schema.Unknown) })
const catalog = Schema.Struct({
  anthropic: Schema.optionalKey(provider),
  openai: Schema.optionalKey(provider),
  "cloudflare-workers-ai": Schema.optionalKey(provider),
  google: Schema.optionalKey(provider),
  openrouter: Schema.optionalKey(provider)
})
const amounts = {
  input: Schema.Finite,
  output: Schema.Finite,
  cache_read: Schema.optionalKey(Schema.Finite),
  cache_write: Schema.optionalKey(Schema.Finite),
  reasoning: Schema.optionalKey(Schema.Finite)
}
const tier = Schema.Struct({ ...amounts, tier: Schema.Struct({ type: Schema.Literal("context"), size: Schema.Int }) })
const model = Schema.Struct({
  id: Schema.String,
  modalities: Schema.Struct({ input: Schema.Array(Schema.String), output: Schema.Array(Schema.String) }),
  cost: Schema.Struct({
    ...amounts,
    tiers: Schema.optionalKey(Schema.Array(tier)),
    context_over_200k: Schema.optionalKey(Schema.Struct(amounts))
  }),
  limit: Schema.optionalKey(Schema.Struct({ context: Schema.Int, output: Schema.Int })),
  tool_call: Schema.optionalKey(Schema.Boolean),
  structured_output: Schema.optionalKey(Schema.Boolean)
})

function rates(cost: typeof model.Type["cost"]) {
  return {
    input: Math.round(cost.input * 1e6),
    output: Math.round(cost.output * 1e6),
    ...(cost.cache_read !== undefined && { cached: Math.round(cost.cache_read * 1e6) }),
    ...(cost.cache_write !== undefined && { cacheWrite: Math.round(cost.cache_write * 1e6) }),
    ...(cost.reasoning !== undefined && { reasoning: Math.round(cost.reasoning * 1e6) })
  }
}

/**
 * Copy only billable fields into an immutable pricing revision.
 * @stability unstable
 * @category conversions
 * @since 0.0.1
 */
export function pricedProfile(
  config: typeof Profile.Type,
  entries: ReadonlyArray<typeof CatalogEntry.Type>,
  now?: number
) {
  const item = catalogModel(entries, config.provider, config.model)
  if (!item && config.provider !== "ollama") return config
  const { input, output, cached, cacheWrite, reasoning, tiers } = item ?? { input: 0, output: 0 }
  return {
    ...config,
    pricing: {
      revision: (config.revision ?? 0) + 1,
      ...(item && now !== undefined && { expiresAt: now + 30 * 86400000 }),
      input,
      output,
      ...(cached !== undefined && { cached }),
      ...(cacheWrite !== undefined && { cacheWrite }),
      ...(reasoning !== undefined && { reasoning }),
      ...(tiers && { tiers })
    }
  }
}

/**
 * Keep provider model IDs separate and convert USD per million tokens to microdollars once.
 * @stability unstable
 * @category decoding
 * @since 0.0.1
 */
export const pricesFrom = Effect.fnUntraced(function*(body: unknown) {
  const source = yield* Schema.decodeUnknownEffect(catalog)(body)
  const entries: Array<typeof CatalogEntry.Type> = []
  for (const provider of ["anthropic", "openai", "google", "openrouter", "cloudflare-workers-ai"] as const) {
    for (const [id, item] of Object.entries(source[provider]?.models ?? {})) {
      if (
        !Schema.is(model)(item) || item.id !== id || !item.modalities.input.includes("text") ||
        !item.modalities.output.includes("text")
      ) continue
      const tiers =
        item.cost.tiers?.map((entry) => ({ above: entry.tier.size, ...rates(entry) })).sort((a, b) =>
          a.above - b.above
        ) ??
          (item.cost.context_over_200k ? [{ above: 200000, ...rates(item.cost.context_over_200k) }] : [])
      const rate = {
        provider: provider === "cloudflare-workers-ai" ? "cloudflare" : provider,
        model: id,
        ...rates(item.cost),
        ...(tiers.length && { tiers }),
        ...(item.limit && { context: item.limit.context, maxTokens: item.limit.output }),
        ...(item.tool_call !== undefined && { tools: item.tool_call }),
        ...(item.structured_output !== undefined && { structured: item.structured_output }),
        vision: item.modalities.input.includes("image")
      }
      if (Schema.is(CatalogEntry)(rate)) entries.push(rate)
    }
  }
  return entries.sort((a, b) => a.model.localeCompare(b.model))
})

/**
 * Only public catalog data crosses the provider boundary.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const catalogPrices = HttpClient.get("https://models.dev/api.json").pipe(
  Effect.flatMap(HttpClientResponse.filterStatusOk),
  Effect.flatMap((response) => response.json),
  Effect.flatMap(pricesFrom),
  Effect.timeout("8 seconds")
)

/**
 * Prices a profile at save time. The catalog price wins for every model the catalog lists, whatever pricing the
 * payload carries, so a profile whose model changed never keeps the old model's rates. A price without `expiresAt`
 * is one the owner set by hand, and it stands for a model the catalog does not list. A catalog price sent back from
 * an earlier save is dropped and read again. An enabled profile needs a price: without one it fails `Unpriced`, and
 * when the catalog is unreachable it fails with the read error, unless the owner set the price by hand.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const resolveProfile = Effect.fnUntraced(function*(payload: typeof Profile.Type, read: typeof catalogPrices) {
  const { pricing: sent, ...unpriced } = payload
  const manual = sent?.expiresAt === undefined ? sent : undefined
  const catalog = payload.enabled && !manual ? read : read.pipe(
    Effect.tapCause((cause) => Effect.logWarning("Model price catalog read fell back", cause)),
    Effect.orElseSucceed(() => [])
  )
  const entries = payload.provider === "ollama" ? [] : yield* catalog
  const listed = catalogModel(entries, payload.provider, payload.model) !== undefined
  const config = listed || !manual
    ? pricedProfile(unpriced, entries, yield* Clock.currentTimeMillis)
    : { ...unpriced, pricing: manual }

  if (!config.pricing && config.enabled) return yield* new AIError({ reason: "Unpriced" })
  return config
})
