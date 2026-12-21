/**
 * Wire contracts for model profiles: providers, disclosure, modes, pricing, role assignments and the workloads a
 * profile must support.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Privacy, Provider } from "@envoyos/sdk/Intelligence"
import { Schema, Struct } from "effect"

import { modelName } from "../Identifiers.ts"

/**
 * A non-negative count or microdollar amount.
 *
 * @internal
 */
export const count = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000000 }))

/** @internal */
export const positive = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))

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

/** @internal */
export const rates = {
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
  connection: Schema.optionalKey(Uuid),
  integration: Schema.optionalKey(Uuid),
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
