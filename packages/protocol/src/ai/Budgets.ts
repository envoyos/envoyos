/**
 * Wire contracts for AI spending limits, blocking constraints and manual settlement.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Uuid } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

import { modelName } from "../Identifiers.ts"
import { Count, Provider } from "./Profiles.ts"

export { BudgetConstraint } from "@envoyos/sdk/Errors"

/**
 * Optional cost, token and request ceilings scoped to one period.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Budget = Schema.Struct({
  period: Schema.Literals(["day", "week", "month"]),
  app: Schema.optionalKey(modelName),
  agent: Schema.optionalKey(modelName),
  role: Schema.optionalKey(modelName),
  model: Schema.optionalKey(Schema.NonEmptyString.check(Schema.isMaxLength(191))),
  notifyOnly: Schema.optionalKey(Schema.Boolean),
  provider: Schema.optionalKey(Provider),
  limit: Count,
  requests: Schema.optionalKey(Count),
  tokens: Schema.optionalKey(Count),
  perRequest: Schema.optionalKey(Count),
  notifyAt: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
  paused: Schema.optionalKey(Schema.Boolean)
})

/**
 * Manual reconciliation requires the exact request ID and verified microdollar charge.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Settlement = Schema.Struct({ id: Uuid, cost: Count })
