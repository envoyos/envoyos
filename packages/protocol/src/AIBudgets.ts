/**
 * Owner views of AI spending: budget windows, request records and daily cost totals. Amounts are microdollars.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { budget } from "./ai/Budgets.ts"
import { providers } from "./ai/Profiles.ts"

const timestamp = Schema.Number

const total = Schema.Number

const optionalCount = Schema.NullOr(Schema.Int)

const optionalText = Schema.NullOr(Schema.String)

/**
 * The current window of one budget. `settled` and `held` are microdollars, `held` counts reservations without a
 * settled charge and `unresolved` counts charges the owner must reconcile. `start` and `resetsAt` are Unix
 * milliseconds in UTC.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BudgetUsage = Schema.Struct({
  limit: total,
  settled: total,
  held: total,
  unresolved: Schema.Int,
  requested: total,
  projected: total,
  remaining: total,
  exceeded: Schema.Boolean,
  blocked: Schema.Boolean,
  warning: Schema.Boolean,
  start: timestamp,
  resetsAt: timestamp,
  requests: Schema.Int,
  tokens: total
})

/**
 * One owner budget with its current window.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const BudgetStatus = Schema.Struct({
  id: Uuid,
  key: Schema.String,
  config: budget,
  usage: BudgetUsage
})

/**
 * One metered model attempt, without the prompt or the output. `reserved` and `cost` are microdollars, and `cost`
 * is null until the charge settles. Times are Unix milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const RequestRecord = Schema.Struct({
  id: Uuid,
  app: Schema.String,
  key: Schema.String,
  attempt: Schema.Int,
  trace: Schema.String,
  agent: optionalText,
  run: optionalText,
  workflow: optionalText,
  profile: Schema.String,
  role: optionalText,
  revision: Schema.Int,
  provider: providers,
  model: Schema.String,
  mode: Schema.String,
  state: Schema.String,
  reason: optionalText,
  pricing: optionalCount,
  reserved: total,
  cost: Schema.NullOr(total),
  estimated: Schema.Int,
  input: optionalCount,
  cached: optionalCount,
  output: optionalCount,
  reasoning: optionalCount,
  tools: optionalCount,
  started: timestamp,
  first: Schema.NullOr(timestamp),
  finished: Schema.NullOr(timestamp)
})

/**
 * Totals for one UTC day and one app, provider, model, agent and role. `day` is the Unix millisecond start of the
 * day. `cost` sums settled charges and `outstanding` sums reservations that have not settled.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const CostRow = Schema.Struct({
  day: timestamp,
  role: optionalText,
  cached: total,
  app: Schema.String,
  provider: providers,
  model: Schema.String,
  agent: optionalText,
  requests: Schema.Int,
  cost: total,
  outstanding: total,
  input: total,
  output: total
})

/**
 * Request outcomes over a whole time range, computed by the server so a capped request list never stands in for the
 * full window. `failureRate` is the share of requests that failed, from 0 to 1. `p95` is the 95th percentile latency
 * in milliseconds over finished requests. Both are `null` when no request qualifies. `unresolved` counts requests
 * whose charge still needs a review.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const UsageSummary = Schema.Struct({
  requests: Schema.Int,
  failureRate: Schema.NullOr(Schema.Number),
  p95: Schema.NullOr(Schema.Number),
  unresolved: Schema.Int
})
