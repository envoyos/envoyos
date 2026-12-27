/**
 * The model a quick start suggests for each tier of a hosted provider. Preferred models come first, in order. When a
 * key offers none of them, the public price catalog picks the closest replacement, so an outdated list still works.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { type CatalogEntry, catalogModel } from "@envoyos/protocol/ai/Catalog"
import type { EmbeddingDimension, Mode, Provider, Tier } from "@envoyos/protocol/ai/Profiles"

type Entry = typeof CatalogEntry.Type
type Hosted = Exclude<typeof Provider.Type, "ollama">
type TextTier = "smart" | "fast"

/**
 * A model for a tier with the abilities its profile declares.
 *
 * @internal
 */
export interface Choice {
  readonly tier: typeof Tier.Type
  readonly model: string
  readonly modes: ReadonlyArray<typeof Mode.Type>
  readonly context: number
  readonly maxTokens: number
  readonly streaming: boolean
  readonly tools: boolean
  readonly dimension?: typeof EmbeddingDimension.Type
}

const preferred: Record<Exclude<Hosted, "compatible">, Record<TextTier, ReadonlyArray<string>>> = {
  anthropic: {
    smart: ["claude-opus-5-5", "claude-sonnet-5-5"],
    fast: ["claude-haiku-5-5", "claude-sonnet-5-5"]
  },
  openai: { smart: ["gpt-6.2-sol", "gpt-6.1-terra"], fast: ["gpt-6-luna"] },
  google: {
    smart: ["gemini-4-hydrogen", "gemini-4-neon"],
    fast: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]
  },
  openrouter: {
    smart: ["anthropic/claude-opus-5.5", "openai/gpt-6.2-sol"],
    fast: ["anthropic/claude-haiku-5.5", "openai/gpt-6-luna"]
  },
  cloudflare: { smart: ["@cf/qwen/qwen3.8-27b"], fast: ["@cf/google/gemma-4-26b-a4b-it"] }
}

// Only a model whose vectors have a length search can index. The other providers offer none the gateway can size.
const embeddings: Partial<
  Record<Hosted, { model: string; dimension: typeof EmbeddingDimension.Type; context: number }>
> = { openai: { model: "text-embedding-3-small", dimension: 1536, context: 8191 } }

// A replacement above this price, 30 USD per million output tokens, would surprise the owner.
const highestOutput = 30_000_000

// A longer prompt costs more per token at several providers.
const longestContext = 200_000

const preferences = (provider: Hosted, tier: TextTier) =>
  provider === "compatible" ? Object.values(preferred).flatMap((models) => models[tier]) : preferred[provider][tier]

// A provider can list only the dated release of an alias it accepts, such as `claude-haiku-5-5-20261001`.
const offers = (available: ReadonlyArray<string>, model: string) =>
  available.some((id) => id === model || (id.startsWith(model + "-") && /^-20\d{6}$/.test(id.slice(model.length))))

const suitable = (entry: Entry) => entry.structured !== false && entry.tools !== false && entry.output > 0

const replacement = (
  provider: Hosted,
  tier: TextTier,
  available: ReadonlyArray<string>,
  entries: ReadonlyArray<Entry>
) => {
  const priced = available.flatMap((model) => {
    const entry = catalogModel(entries, provider, model)

    return entry && suitable(entry) && entry.output <= highestOutput ? [{ model, output: entry.output }] : []
  }).sort((left, right) => left.output - right.output)

  return (tier === "smart" ? priced.at(-1) : priced[0])?.model
}

/**
 * The abilities of a hosted text model. The catalog knows them for public models. A private one is assumed to stream,
 * use tools and answer with JSON, but not to read images.
 *
 * @internal
 */
export const hostedChoice = (
  tier: TextTier,
  provider: Hosted,
  model: string,
  entries: ReadonlyArray<Entry>
): Choice => {
  const entry = catalogModel(entries, provider, model)
  const context = Math.min(entry?.context ?? 32_000, longestContext)

  return {
    tier,
    model,
    modes: [
      "text",
      ...entry?.structured === false ? [] : ["structured" as const],
      ...entry?.vision ? ["vision" as const] : []
    ],
    context,
    maxTokens: Math.min(entry?.maxTokens ?? 8000, 8000, context),
    streaming: true,
    tools: entry?.tools !== false
  }
}

/**
 * The suggested model ID of a text tier among the `available` ones, or `undefined` when none can serve apps.
 *
 * @internal
 */
export const recommend = (
  provider: Hosted,
  tier: TextTier,
  available: ReadonlyArray<string>,
  entries: ReadonlyArray<Entry>
) =>
  preferences(provider, tier).find((model) => offers(available, model)) ??
    replacement(provider, tier, available, entries) ??
    (provider === "compatible" ? available.find((model) => !/embed|rerank|whisper|tts/i.test(model)) : undefined)

/**
 * The embedding model of a hosted provider, when it has one that search can index and the key may use it.
 *
 * @internal
 */
export const hostedEmbedding = (provider: Hosted, available: ReadonlyArray<string>): Choice | undefined => {
  const found = embeddings[provider]
  if (!found || !available.includes(found.model)) return undefined

  const { model, dimension, context } = found

  return {
    tier: "embedding",
    model,
    dimension,
    context,
    maxTokens: 1,
    modes: ["embedding"],
    streaming: false,
    tools: false
  }
}
