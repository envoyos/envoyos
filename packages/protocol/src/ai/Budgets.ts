/**
 * Wire contracts for AI spending limits, blocking constraints and manual settlement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { BudgetConstraint } from "@envoyos/sdk/Errors"
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { modelName } from "../Identifiers.ts"
import { count, providers } from "./Profiles.ts"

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
export const constraint = BudgetConstraint

/**
 * Manual reconciliation requires the exact request ID and verified microdollar charge.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const settlement = Schema.Struct({ id: Uuid, cost: count })
