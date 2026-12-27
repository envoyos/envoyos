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

export { Privacy, Provider } from "@envoyos/sdk/Intelligence"

/**
 * A non-negative count or microdollar amount.
 *
 * @internal
 */
export const Count = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000000 }))

/** @internal */
export const Positive = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))

/**
 * The requested operation selects a capability before provider routing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Mode = Schema.Literals(["text", "structured", "embedding", "vision", "transcription", "image", "rerank"])

/**
 * Vector lengths that search can index. Each size has its own partial HNSW index in the baseline.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const EmbeddingDimension = Schema.Literals([384, 768, 1024, 1536])

const tokenRates = {
  input: Count,
  output: Count,
  cached: Schema.optionalKey(Count),
  cacheWrite: Schema.optionalKey(Count),
  reasoning: Schema.optionalKey(Count)
}

/** @internal */
export const rates = {
  ...tokenRates,
  tiers: Schema.optionalKey(Schema.Array(Schema.Struct({ above: Positive, ...tokenRates })))
}

/**
 * Price in microdollars per million tokens plus fixed microdollars per call.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Pricing = Schema.Struct({
  revision: Positive,
  expiresAt: Schema.optionalKey(Schema.Int),
  ...rates,
  tool: Schema.optionalKey(Count),
  fixed: Schema.optionalKey(Count)
})

const binding = {
  app: modelName,
  role: modelName,
  fallback: Schema.optionalKey(modelName),
  allowExternal: Schema.optionalKey(Schema.Boolean),
  allowCrossProvider: Schema.optionalKey(Schema.Boolean)
}

/**
 * What a default profile is for. `smart` serves every role that streams, uses tools or reads images, `fast` serves the
 * roles that only return structured output, and `embedding` serves search vectors.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Tier = Schema.Literals(["smart", "fast", "embedding"])

/**
 * An HTTPS base URL including the API prefix, or the origin of a private Ollama server. The gateway checks the address
 * again before each call.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BaseUrl = Schema.String.check(
  Schema.isPattern(/^https?:\/\/[^\s?#@]+$/),
  Schema.isMaxLength(512)
)

/**
 * A profile name has one active revision and may compete for several aliases.
 *
 * `default` makes the profile serve every role of its tier in every installed app, and in each app installed later,
 * unless the owner assigned that role to another profile. At most one profile holds a tier. Such a role appears in
 * `roles` with `derived: true` and is never stored. `declined` lists the roles the owner turned off, so no default
 * serves them. A save that leaves out `default`, `declined` or `baseUrl` keeps the stored value, and `default: null`
 * ends the default.
 *
 * `baseUrl` is the address of a `compatible`, `ollama` or `cloudflare` provider. Without it the deployment environment
 * decides.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Profile = Schema.Struct({
  name: modelName,
  model: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9@][a-zA-Z0-9._:/@~-]{0,190}$/)),
  provider: Provider,
  connection: Schema.optionalKey(Uuid),
  integration: Schema.optionalKey(Uuid),
  apps: Schema.Array(modelName),
  roles: Schema.optionalKey(
    Schema.Array(Schema.Struct({ ...binding, derived: Schema.optionalKey(Schema.Boolean) }))
  ),
  default: Schema.optionalKey(Schema.NullOr(Tier)),
  declined: Schema.optionalKey(Schema.Array(Schema.Struct({ app: modelName, role: modelName }))),
  baseUrl: Schema.optionalKey(BaseUrl),
  aliases: Schema.Array(modelName),
  modes: Schema.Array(Mode),
  enabled: Schema.Boolean,
  privacy: Schema.Array(Privacy),
  context: Positive,
  maxTokens: Positive,
  streaming: Schema.Boolean,
  tools: Schema.optionalKey(Schema.Boolean),
  temperature: Schema.optionalKey(Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 1 }))),
  priority: Schema.optionalKey(Count),
  timeoutMs: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 100, maximum: 600000 }))),
  concurrency: Schema.optionalKey(Positive),
  pricing: Schema.optionalKey(Pricing),
  dimension: Schema.optionalKey(EmbeddingDimension),
  revision: Schema.optionalKey(Positive)
})

/**
 * The parts of a profile that describe its model, for pickers that must not see routing or pricing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ModelSummary = Profile.mapFields(Struct.pick(["provider", "model", "modes", "context"]))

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
export function supports(config: typeof Profile.Type, app: string, role: string) {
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
 * A role an app or the platform declares, with what its model must be able to do.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface Workload {
  readonly app: string
  readonly role: string
  readonly modes: ReadonlyArray<typeof Mode.Type>
  readonly streaming: boolean
  readonly tools: boolean
}

/**
 * The tier whose default profile serves a role. A role that only returns structured output, such as a classifier, runs
 * often and briefly, so it gets the fast model.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function tierOf(workload: Workload): typeof Tier.Type {
  if (workload.modes.every((mode) => mode === "embedding")) return "embedding"

  const brief = !workload.streaming && !workload.tools && workload.modes.every((mode) => mode === "structured")

  return brief ? "fast" : "smart"
}

/**
 * Compare the prior binding before moving an application role. Null revokes access.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Assignment = Schema.Struct({
  ...binding,
  previous: Schema.NullOr(modelName),
  profile: Schema.NullOr(modelName)
})
