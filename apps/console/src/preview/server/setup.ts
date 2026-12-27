/**
 * The `setup` group, served from the world with the handlers Home's preview shares.
 * @stability unstable
 * @since 0.0.1
 */
import * as Store from "@envoyos/preview/Store"
import type { AiResult } from "@envoyos/protocol/Setup"
import { setupHandlers } from "@envoyos/react-host/setup/preview/Handlers"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import { connectProvider, nextId } from "../actions/intelligence.ts"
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

// The AI pages list the provider and the limit the step set, as they do on a real server.
const keepAi = Effect.fnUntraced(function*({ provider, monthlyLimit }: typeof AiResult.Type) {
  const { intelligence: { budgets, connections } } = yield* Store.read<World>()
  const known = connections.find((item) => item.provider === provider)?.id
  const connection = known ?? nextId("provider", connections.map((item) => item.id))
  if (!known) yield* Store.act(connectProvider, connection, provider, null)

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
      // It reuses the provider and the limit there are, so these writes cannot refuse.
      ai: (request) => Effect.tap(handlers.ai(request), (result) => Effect.orDie(keepAi(result)))
    })
)
