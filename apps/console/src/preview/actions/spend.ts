/**
 * The spend actions of the intelligence domain: set, remove and breach budgets, settle AI requests and record
 * evaluations. They change only the spend rows, so their changes send a refresh rather than a live hint.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { budget as Budget } from "@envoyos/protocol/ai/Budgets"
import type { Evaluation } from "@envoyos/protocol/Knowledge"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { Result } from "effect"

import type { IntelligenceSlice } from "../world/intelligence.ts"
import { budgetKey, budgetStatus, installationIdOf } from "../world/spend.ts"
import type { World } from "../world/World.ts"

type Outcome<E> = Result.Result<Store.Change<World>, E>

const update = (world: World, patch: Partial<IntelligenceSlice>): World => ({
  ...world,
  intelligence: { ...world.intelligence, ...patch }
})

/**
 * Set a budget. A budget over the same dimensions replaces the earlier one and keeps its id.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const setBudget = Store.defineAction(
  "intelligence.setBudget",
  (world: World, id: string, config: typeof Budget.Type) => {
    const key = budgetKey(config)
    const current = world.intelligence.budgets.find((item) => item.key === key)

    return Store.change(update(world, {
      budgets: current
        ? world.intelligence.budgets.map((item) => item.key === key ? { ...item, config } : item)
        : [...world.intelligence.budgets, { id, key, config }]
    }))
  }
)

/**
 * Remove a budget.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const removeBudget = Store.defineAction(
  "intelligence.removeBudget",
  (world: World, id: string) =>
    world.intelligence.budgets.some((item) => item.id === id)
      ? Store.change(update(world, { budgets: world.intelligence.budgets.filter((item) => item.id !== id) }))
      : Result.fail(new Missing({}))
)

/**
 * Spend past a budget's limit today, so it reads exceeded and, unless it only notifies, blocks new requests.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const breachBudget = Store.defineAction("intelligence.breachBudget", (world: World, id: string) => {
  const policy = world.intelligence.budgets.find((item) => item.id === id)
  if (!policy) return Result.fail(new Missing({}))

  const { config } = policy
  const { usage } = budgetStatus(world.intelligence, policy, world.now)
  const day = Math.floor(world.now / 86_400_000) * 86_400_000

  return Store.change(update(world, {
    costs: [...world.intelligence.costs, {
      day,
      app: config.app ?? installationIdOf(world.cast, "tide"),
      role: config.role ?? "drafting",
      agent: config.agent ?? null,
      provider: config.provider ?? "anthropic",
      model: config.model ?? "claude-sonnet-5-5",
      requests: 1,
      input: 4000,
      output: 1200,
      cached: 0,
      cost: usage.remaining + Math.ceil(config.limit / 20),
      outstanding: 0
    }]
  }))
})

/**
 * Settle the verified cost of an unsettled AI request. A settled request conflicts.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const settleRequest = Store.defineAction(
  "intelligence.settleRequest",
  (world: World, id: string, cost: number): Outcome<Missing | Conflict> => {
    const request = world.intelligence.requests.find((item) => item.id === id)
    if (!request) return Result.fail(new Missing({}))
    if (request.cost !== null) return Result.fail(new Conflict({}))

    return Store.change(update(world, {
      requests: world.intelligence.requests.map((item) =>
        item.id === id ? { ...item, cost, state: "completed", finished: item.finished ?? world.now } : item
      )
    }))
  }
)

/**
 * Record a finished evaluation.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const recordEvaluation = Store.defineAction(
  "intelligence.recordEvaluation",
  (world: World, evaluation: typeof Evaluation.Type) =>
    Store.change(update(world, { evaluations: [evaluation, ...world.intelligence.evaluations] }))
)

/**
 * The spend actions.
 * @stability unstable
 * @category actions
 * @since 0.0.1
 */
export const spendActions: ReadonlyArray<Store.AnyAction<World>> = [
  setBudget,
  removeBudget,
  breachBudget,
  settleRequest,
  recordEvaluation
]
