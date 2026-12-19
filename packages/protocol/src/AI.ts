/**
 * Wire contracts for model configuration, generation and fixed-precision cost accounting.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { modelName as name } from "./Identifiers.ts"

const id = Schema.String.check(Schema.isUUID())

const count = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1000000000000 }))

const positive = Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 10000000 }))

/**
 * Supported model providers with independent credentials.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const providers = Schema.Literals([
  "openai",
  "anthropic",
  "google",
  "openrouter",
  "cloudflare",
  "ollama",
  "compatible"
])

/**
 * Maximum disclosure authorized by the caller.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const privacy = Schema.Literals(["public", "internal", "confidential", "private", "restricted"])

/**
 * The requested operation selects a capability before provider routing.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const mode = Schema.Literals(["text", "structured", "embedding", "vision", "transcription", "image", "rerank"])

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
  app: name,
  role: name,
  fallback: Schema.optionalKey(name),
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
  name,
  model: Schema.String.check(Schema.isPattern(/^[a-zA-Z0-9@][a-zA-Z0-9._:/@~-]{0,190}$/)),
  provider: providers,
  connection: Schema.optionalKey(id),
  integration: Schema.optionalKey(id),
  apps: Schema.Array(name),
  roles: Schema.optionalKey(Schema.Array(Schema.Struct(binding))),
  aliases: Schema.Array(name),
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
  revision: Schema.optionalKey(positive)
})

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
export const installation = Schema.Struct({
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
  { app: "system", role: "console-filter", modes: ["structured"], streaming: false, tools: false }
] as const

/**
 * Validate assignments against declared capabilities before the first generation.
 *
 * @stability unstable
 * @category guards
 * @since 0.0.1
 */
export function supports(config: typeof profile.Type, app: string, role: string) {
  const required = workloads.find((item) => item.app === app && item.role === role)

  if (!required) return true
  if (!config.privacy.includes("internal")) return false
  if (app === "system" && config.maxTokens < 600) return false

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
  previous: Schema.NullOr(name),
  profile: Schema.NullOr(name)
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
  app: Schema.optionalKey(name),
  agent: Schema.optionalKey(name),
  role: Schema.optionalKey(name),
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
export const constraint = Schema.Struct({
  id,
  kind: Schema.Literals(["paused", "perRequest", "spend", "requests", "tokens"]),
  period: budget.fields.period,
  resetsAt: Schema.Int
})

/**
 * Manual reconciliation requires the exact request ID and verified microdollar charge.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const settlement = Schema.Struct({ id, cost: count })

const tool = Schema.Struct({ name, description: Schema.String, input: Schema.JsonObject })

const proposal = Schema.Struct({ id: Schema.String, name: Schema.String, input: Schema.JsonObject })

/**
 * One logical invocation. The caller supplies a unique key with no prompt content.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const request = Schema.Struct({
  key: name,
  profile: name,
  prompt: Schema.NonEmptyString.check(Schema.isMaxLength(1000000)),
  mode: Schema.optionalKey(mode),
  privacy: Schema.optionalKey(privacy),
  maxTokens: Schema.optionalKey(positive),
  system: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(100000))),
  maxCost: Schema.optionalKey(count),
  schema: Schema.optionalKey(Schema.JsonObject),
  media: Schema.optionalKey(Schema.Struct({
    mime: Schema.Literals(["image/png", "image/jpeg", "image/webp", "audio/mpeg", "audio/wav"]),
    base64: Schema.NonEmptyString.check(Schema.isMaxLength(12000000), Schema.isPattern(/^[a-zA-Z0-9+/]+={0,2}$/))
  })),
  tools: Schema.optionalKey(Schema.Array(tool).check(Schema.isMaxLength(64))),
  revision: Schema.optionalKey(positive)
})

/**
 * A result reports actual cost only after settlement. Unknown charges retain the reservation.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const result = Schema.Struct({
  model: Schema.NonEmptyString,
  charge: Schema.Literals(["settled", "unresolved"]),
  id,
  profile: name,
  revision: positive,
  provider: providers,
  text: Schema.String,
  object: Schema.optionalKey(Schema.Json),
  vector: Schema.optionalKey(Schema.Array(Schema.Finite)),
  image: Schema.optionalKey(Schema.String),
  tools: Schema.Array(proposal),
  usage: Schema.optionalKey(Schema.Struct({
    input: Schema.Int,
    output: Schema.Int,
    cached: Schema.Int,
    cacheWrite: Schema.optionalKey(Schema.Int),
    reasoning: Schema.Int
  })),
  reserved: count,
  cost: Schema.NullOr(count)
})

/**
 * Ordered stream messages. A successful stream ends with its settled result.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const chunk = Schema.Union([
  Schema.Struct({ type: Schema.Literal("started"), id, profile: name }),
  Schema.Struct({ type: Schema.Literal("text"), text: Schema.String }),
  Schema.Struct({ type: Schema.Literal("tool"), proposal }),
  Schema.Struct({ type: Schema.Literal("completed"), result }),
  Schema.Struct({
    type: Schema.Literal("failed"),
    reason: Schema.String,
    constraint: Schema.optionalKey(constraint),
    charge: Schema.Literals(["uncharged", "settled", "unresolved"]),
    receipt: Schema.optionalKey(id)
  })
])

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
