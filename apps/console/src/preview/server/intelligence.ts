/**
 * The `intelligence` group: provider keys, models, budgets and spend. Reads answer from the world through `intelligenceFixtures`, so the encode
 * test checks what is served. An endpoint the world does not cover yet dies with `unsimulated`; the route test
 * reports it. Endpoints are grouped by the domain that simulates them.
 * @stability unstable
 * @since 0.0.1
 */
import type { intelligence } from "@envoyos/api/Intelligence"
import { EnvoyosApi } from "@envoyos/client/Atoms"
import * as Store from "@envoyos/preview/Store"
import type * as Testing from "@envoyos/preview/Testing"
import { unsimulated } from "@envoyos/preview/Transport"
import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"

import type { World } from "../world/World.ts"

const world = Store.read<World>()

/**
 * What each simulated read of `intelligence` serves, built from the world.
 * @stability unstable
 * @category fixtures
 * @since 0.0.1
 */
export const intelligenceFixtures = {
  intelligence: {
    // Domain C: observability, intelligence and connections
    connections: (world) => world.intelligence.connections,
    costs: (world) => world.intelligence.costs
  }
} satisfies Testing.Fixtures<typeof intelligence, World>

/**
 * The `intelligence` handlers.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const intelligenceGroup = HttpApiBuilder.group(EnvoyosApi, "intelligence", (handlers) =>
  handlers.handleAll({
    // Domain C: observability, intelligence and connections
    designWidget: () => unsimulated("intelligence", "designWidget"),
    filters: () => unsimulated("intelligence", "filters"),
    localModels: () => unsimulated("intelligence", "localModels"),
    catalog: () => unsimulated("intelligence", "catalog"),
    providers: () => unsimulated("intelligence", "providers"),
    connections: () => Effect.map(world, intelligenceFixtures.intelligence.connections),
    addConnection: () => unsimulated("intelligence", "addConnection"),
    updateConnection: () => unsimulated("intelligence", "updateConnection"),
    testConnection: () => unsimulated("intelligence", "testConnection"),
    connect: () => unsimulated("intelligence", "connect"),
    install: () => unsimulated("intelligence", "install"),
    profiles: () => unsimulated("intelligence", "profiles"),
    models: () => unsimulated("intelligence", "models"),
    configure: () => unsimulated("intelligence", "configure"),
    budgets: () => unsimulated("intelligence", "budgets"),
    roles: () => unsimulated("intelligence", "roles"),
    assignRole: () => unsimulated("intelligence", "assignRole"),
    removeBudget: () => unsimulated("intelligence", "removeBudget"),
    budget: () => unsimulated("intelligence", "budget"),
    settle: () => unsimulated("intelligence", "settle"),
    costs: () => Effect.map(world, intelligenceFixtures.intelligence.costs),
    usageSummary: () => unsimulated("intelligence", "usageSummary"),
    requests: () => unsimulated("intelligence", "requests"),
    request: () => unsimulated("intelligence", "request"),
    history: () => unsimulated("intelligence", "history"),
    evaluate: () => unsimulated("intelligence", "evaluate"),
    index: () => unsimulated("intelligence", "index"),
    skills: () => unsimulated("intelligence", "skills"),
    prompts: () => unsimulated("intelligence", "prompts"),
    publish: () => unsimulated("intelligence", "publish"),
    memories: () => unsimulated("intelligence", "memories"),
    remember: () => unsimulated("intelligence", "remember"),
    change: () => unsimulated("intelligence", "change")
  }))
