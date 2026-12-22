/**
 * Tests which intelligence queries a write refetches.
 */
import { assert, it } from "@effect/vitest"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { type AsyncResult, Atom, AtomRegistry } from "effect/reactivity"

import { agentsAtom } from "../../src/features/intelligence/atoms/agents.ts"
import { budgetsAtom, saveBudget } from "../../src/features/intelligence/atoms/budgets.ts"

const budget = { period: "month", limit: 10_000_000 } as const

const status = {
  id: "00000000-0000-4000-8000-000000000001",
  key: "month",
  config: budget,
  usage: {
    limit: 10_000_000,
    settled: 0,
    held: 0,
    unresolved: 0,
    requested: 0,
    projected: 0,
    remaining: 10_000_000,
    exceeded: false,
    blocked: false,
    warning: false,
    start: 0,
    resetsAt: 86_400_000,
    requests: 0,
    tokens: 0
  }
}

// The atom runtime builds its own client, so a global layer is the only way to answer its requests.
const requests: Array<string> = []

Atom.runtime.addGlobalLayer(
  Layer.succeed(FetchHttpClient.Fetch, (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : String(input))
    const method = init?.method ?? "GET"
    requests.push(method + " " + pathname)

    return Promise.resolve(Response.json(method === "POST" ? status : []))
  })
)

const reads = (path: string) => requests.filter((request) => request === "GET " + path).length

it.effect("saving a budget refetches the budgets, not the agents", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, { _tag: "Live", origin: "https://api.example.test" })
    const watched: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>> = [budgetsAtom, agentsAtom]
    for (const atom of watched) registry.mount(atom)
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)
    requests.length = 0

    registry.set(saveBudget, budget)
    yield* AtomRegistry.getResult(registry, saveBudget, { suspendOnWaiting: true })
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)

    assert.deepStrictEqual(requests.filter((request) => request.startsWith("POST")), ["POST /system/ai/budgets"])
    assert.strictEqual(reads("/system/ai/budgets"), 1)
    assert.strictEqual(reads("/system/agents"), 0)
  }))
