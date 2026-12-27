/**
 * The `setup` group, served from the world with the handlers Home's preview shares.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { QuickStartResult } from "@envoyos/protocol/ai/QuickStart"
import { setupHandlers } from "@envoyos/react-host/setup/preview/Handlers"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { connectProvider, nextId, saveProfile } from "../actions/intelligence.ts"
import { setup } from "../actions/setup.ts"
import { setBudget } from "../actions/spend.ts"
import { ConsoleApi } from "../api.ts"
import { setupApps, setupState } from "../world/setup.ts"
import { budgetKey } from "../world/spend.ts"
import type { World } from "../world/World.ts"

/**
 * What each setup read serves.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const setupFixtures = {
  setup: { state: setupState, apps: setupApps, telegram: (world: World) => world.setup.state.telegram }
}

const handlers = setupHandlers(setup, { state: setupState, apps: setupApps })

// The AI pages list the provider, the models and the limit the quick start set, as they do on a real server.
const keepAi = Effect.fnUntraced(function*({ provider, models, monthlyLimit }: typeof QuickStartResult.Type) {
  const { intelligence: { budgets, connections, profiles } } = yield* Store.read<World>()
  const known = connections.find((item) => item.provider === provider)?.id
  const connection = known ?? nextId("provider", connections.map((item) => item.id))
  if (!known) yield* Store.act(connectProvider, connection, provider, null)

  for (const { tier, model } of models) {
    yield* Store.act(saveProfile, {
      roles: [],
      apps: [],
      aliases: [],
      streaming: true,
      tools: true,
      privacy: ["internal"],
      maxTokens: 8000,
      context: 96000,
      modes: ["text", "structured"],
      ...profiles.find((item) => item.name === tier),
      name: tier,
      default: tier,
      model,
      provider,
      connection,
      enabled: true
    })
  }

  const budget = { period: "month", limit: monthlyLimit, notifyAt: 80 } as const
  const key = budgetKey(budget)
  const id = budgets.find((item) => item.key === key)?.id ?? nextId("budget", budgets.map((item) => item.id))
  yield* Store.act(setBudget, id, budget)
})

/**
 * The `setup` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const setupGroup = HttpApiBuilder.group(
  ConsoleApi,
  "setup",
  (group) =>
    group.handleAll({
      ...handlers,
      // It reuses the provider, the models and the limit there are, so these writes cannot refuse.
      ai: (request) => Effect.tap(handlers.ai(request), (result) => Effect.orDie(keepAi(result)))
    })
)
