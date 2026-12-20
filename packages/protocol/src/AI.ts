/**
 * Wire contracts for model configuration, generation and fixed-precision cost accounting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import {
  Chunk,
  Constraint,
  Generation,
  ImageMediaType,
  Privacy,
  type Prompt,
  Provider,
  TokenUsage,
  Tool
} from "@envoyos/sdk/Intelligence"
import { Schema, Struct } from "effect"

import { modelName } from "./Identifiers.ts"

const id = Uuid

const count = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000000 }))

const positive = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))

/**
 * Supported model providers with independent credentials.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const providers = Provider

/**
 * Maximum disclosure authorized by the caller.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const privacy = Privacy

/**
 * The requested operation selects a capability before provider routing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mode = Schema.Literals(["text", "structured", "embedding", "vision", "transcription", "image", "rerank"])

/**
 * Vector lengths that search can index. Each size has its own partial HNSW index in the baseline.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingDimension = Schema.Literals([384, 768, 1024, 1536])

const tokenRates = {
  input: count,
  output: count,
  cached: Schema.optionalKey(count),
  cacheWrite: Schema.optionalKey(count),
  reasoning: Schema.optionalKey(count)
}
const rates = {
  ...tokenRates,
  tiers: Schema.optionalKey(Schema.Array(Schema.Struct({ above: positive, ...tokenRates })))
}

/**
 * Price in microdollars per million tokens plus fixed microdollars per call.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const pricing = Schema.Struct({
  revision: positive,
  expiresAt: Schema.optionalKey(Schema.Int),
  ...rates,
  tool: Schema.optionalKey(count),
  fixed: Schema.optionalKey(count)
})

const binding = {
  app: modelName,
  role: modelName,
  fallback: Schema.optionalKey(modelName),
  allowExternal: Schema.optionalKey(Schema.Boolean),
  allowCrossProvider: Schema.optionalKey(Schema.Boolean)
}

/**
 * A profile name has one active revision and may compete for several aliases.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const profile = Schema.Struct({
  name: modelName,
  model: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9@][a-zA-Z0-9._:/@~-]{0,190}$/)),
  provider: providers,
  connection: Schema.optionalKey(id),
  integration: Schema.optionalKey(id),
  apps: Schema.Array(modelName),
  roles: Schema.optionalKey(Schema.Array(Schema.Struct(binding))),
  aliases: Schema.Array(modelName),
  modes: Schema.Array(mode),
  enabled: Schema.Boolean,
  privacy: Schema.Array(privacy),
  context: positive,
  maxTokens: positive,
  streaming: Schema.Boolean,
  tools: Schema.optionalKey(Schema.Boolean),
  temperature: Schema.optionalKey(Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }))),
  priority: Schema.optionalKey(count),
  timeoutMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 600000 }))),
  concurrency: Schema.optionalKey(positive),
  pricing: Schema.optionalKey(pricing),
  dimension: Schema.optionalKey(embeddingDimension),
  revision: Schema.optionalKey(positive)
})

/**
 * The parts of a profile that describe its model, for pickers that must not see routing or pricing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelSummary = profile.mapFields(Struct.pick(["provider", "model", "modes", "context"]))

/**
 * Provider secrets are written once and returned as vault references.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const secret = Schema.Struct({
  provider: providers,
  key: Schema.Redacted(Schema.NonEmptyString.check(Schema.isMaxLength(4096)))
})

/**
 * Provider key metadata visible to the owner.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const connection = Schema.Struct({
  id,
  provider: providers,
  name: Schema.NonEmptyString,
  createdAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  rotatedAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  lastUsedAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  enabled: Schema.Boolean
})

/**
 * A unique display name for a new provider key.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const newConnection = Schema.Struct({
  ...secret.fields,
  name: Schema.NonEmptyString.check(Schema.isTrimmed(), Schema.isMaxLength(80))
})

/**
 * Rotate a key or change its availability.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const changeConnection = Schema.Union([secret, Schema.Struct({ provider: providers, enabled: Schema.Boolean })])

/**
 * A single vault write can bind multiple roles without returning key material.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const modelSetup = Schema.Struct({
  secret,
  profiles: Schema.Array(profile).check(Schema.isMinLength(1), Schema.isMaxLength(2))
})

/**
 * Named workloads that require more than the default text capability.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workloads = [
  { app: "system", role: "home-widget", modes: ["structured"], streaming: false, tools: false },
  { app: "system", role: "console-filter", modes: ["structured"], streaming: false, tools: false },
  { app: "system", role: "search-embedding", modes: ["embedding"], streaming: false, tools: false }
] as const

/**
 * Validate assignments against declared capabilities before the first generation. An embedding-only workload
 * produces no text, so it needs a declared vector size instead of an output budget.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function supports(config: typeof profile.Type, app: string, role: string) {
  const required = workloads.find((item) => item.app === app && item.role === role)

  if (!required) return true
  if (!config.privacy.includes("internal")) return false

  const embeddingOnly = required.modes.every((mode) => mode === "embedding")

  if (embeddingOnly && config.dimension === undefined) return false
  if (app === "system" && !embeddingOnly && config.maxTokens < 600) return false

  return (!required.streaming || config.streaming) && (!required.tools || config.tools) &&
    required.modes.every((mode) => config.modes.includes(mode))
}

/**
 * Compare the prior binding before moving an application role. Null revokes access.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const assignment = Schema.Struct({
  ...binding,
  previous: Schema.NullOr(modelName),
  profile: Schema.NullOr(modelName)
})

/**
 * Optional cost, token and request ceilings scoped to one period.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const budget = Schema.Struct({
  period: Schema.Literals(["day", "week", "month"]),
  app: Schema.optionalKey(modelName),
  agent: Schema.optionalKey(modelName),
  role: Schema.optionalKey(modelName),
  model: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(191))),
  notifyOnly: Schema.optionalKey(Schema.Boolean),
  provider: Schema.optionalKey(providers),
  limit: count,
  requests: Schema.optionalKey(count),
  tokens: Schema.optionalKey(count),
  perRequest: Schema.optionalKey(count),
  notifyAt: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
  paused: Schema.optionalKey(Schema.Boolean)
})

/**
 * Identify a blocking constraint without exposing another application's usage.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const constraint = Constraint

/**
 * Manual reconciliation requires the exact request ID and verified microdollar charge.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const settlement = Schema.Struct({ id, cost: count })

/**
 * One logical invocation. The caller supplies a unique key with no prompt content.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const request = Schema.Struct({
  key: modelName,
  profile: modelName,
  prompt: Schema.NonEmptyString.check(Schema.isMaxLength(1000000)),
  mode: Schema.optionalKey(mode),
  privacy: Schema.optionalKey(privacy),
  maxTokens: Schema.optionalKey(positive),
  system: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(100000))),
  maxCost: Schema.optionalKey(count),
  schema: Schema.optionalKey(
    Schema.JsonObject.annotate({
      description: "Open by design: a JSON Schema document the structured output must match."
    })
  ),
  media: Schema.optionalKey(Schema.Struct({
    mime: Schema.Literals([...ImageMediaType.literals, "audio/mpeg", "audio/wav"]),
    base64: Schema.NonEmptyString.check(Schema.isMaxLength(12000000), Schema.isPattern(/^[a-zA-Z0-9+/]+={0,2}$/))
  })),
  tools: Schema.optionalKey(Schema.Array(Tool).check(Schema.isMaxLength(64))),
  revision: Schema.optionalKey(positive)
})

/**
 * One text to embed, before the gateway cuts it to the profile's context.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingInput = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(32768))

/**
 * One batched embedding call. The caller supplies a unique key for the whole batch, with no input content.
 * Each input longer than the profile's context, in UTF-8 bytes, is cut to that length before it is sent.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingRequest = Schema.Struct({
  key: Schema.NonEmptyString.check(Schema.isMaxLength(1000)),
  profile: modelName,
  revision: Schema.optionalKey(positive),
  privacy: Schema.optionalKey(privacy),
  maxCost: Schema.optionalKey(count),
  inputs: Schema.Array(embeddingInput).check(Schema.isMinLength(1), Schema.isMaxLength(128))
})

/**
 * One vector per input, in input order, each `dimension` long. `reserved` and `cost` are in microdollars, and a
 * null cost means the charge still needs reconciliation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const embeddingResult = Schema.Struct({
  id,
  vectors: Schema.Array(Schema.Array(Schema.Finite)),
  dimension: embeddingDimension,
  profile: modelName,
  revision: positive,
  provider: providers,
  model: Schema.NonEmptyString,
  usage: Schema.optionalKey(TokenUsage),
  charge: Schema.Literals(["settled", "unresolved"]),
  reserved: count,
  cost: Schema.NullOr(count)
})

/**
 * Map an installed application's prompt to one gateway request. `schema` applies only in structured mode.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const fromPrompt = (
  prompt: typeof Prompt.Type,
  selected: typeof mode.Type,
  schema?: Schema.JsonObject
): typeof request.Type => ({
  key: prompt.key,
  profile: prompt.role,
  ...(prompt.assignment ? { revision: prompt.assignment.revision } : {}),
  prompt: prompt.input,
  privacy: prompt.privacy,
  mode: selected,
  ...(prompt.maxOutputTokens !== undefined ? { maxTokens: prompt.maxOutputTokens } : {}),
  ...(prompt.maxCost !== undefined ? { maxCost: prompt.maxCost } : {}),
  ...(prompt.system ? { system: prompt.system } : {}),
  ...(prompt.tools ? { tools: prompt.tools } : {}),
  ...(prompt.image ? { media: prompt.image } : {}),
  ...(schema ? { schema } : {})
})

/**
 * A result reports actual cost only after settlement. Unknown charges retain the reservation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const result = Generation

/**
 * Ordered stream messages. A successful stream ends with its settled result.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const chunk = Chunk

/**
 * Base prices per million tokens in USD microdollars.
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const catalogEntry = Schema.Struct({
  provider: providers,
  model: profile.fields.model,
  ...rates,
  context: Schema.optionalKey(positive),
  maxTokens: Schema.optionalKey(positive),
  tools: Schema.optionalKey(Schema.Boolean),
  vision: Schema.optionalKey(Schema.Boolean),
  structured: Schema.optionalKey(Schema.Boolean)
})

/**
 * Custom endpoints may reuse an unambiguous catalog ID. Never guess from partial names.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function catalogModel(
  entries: ReadonlyArray<typeof catalogEntry.Type>,
  provider: typeof providers.Type,
  model: string
) {
  const matches = entries.filter((item) =>
    item.model === model && (item.provider === provider || provider === "compatible")
  )
  return matches.length === 1 ? matches[0] : undefined
}
