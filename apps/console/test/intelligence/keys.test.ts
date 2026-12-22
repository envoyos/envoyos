/**
 * Tests which intelligence queries a write refetches.
 */
import { assert, it } from "@effect/vitest"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { Effect } from "effect"
import { type AsyncResult, type Atom, AtomRegistry } from "effect/reactivity"

import { agentsAtom } from "../../src/features/intelligence/atoms/agents.ts"
import { budgetsAtom, saveBudget } from "../../src/features/intelligence/atoms/budgets.ts"
import { answerWith, forgetRequests, reads, requests } from "../fixtures/Fetch.ts"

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

it.effect("saving a budget refetches the budgets, not the agents", () =>
  Effect.gen(function*() {
    answerWith((method) => method === "POST" ? status : [])

    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, { _tag: "Live", origin: "https://api.example.test" })
    const watched: ReadonlyArray<Atom.Atom<AsyncResult.AsyncResult<unknown, unknown>>> = [budgetsAtom, agentsAtom]
    for (const atom of watched) registry.mount(atom)
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)
    forgetRequests()

    registry.set(saveBudget, budget)
    yield* AtomRegistry.getResult(registry, saveBudget, { suspendOnWaiting: true })
    for (const atom of watched) yield* AtomRegistry.getResult(registry, atom)

    assert.deepStrictEqual(requests.filter((request) => request.startsWith("POST")), ["POST /system/ai/budgets"])
    assert.strictEqual(reads("/system/ai/budgets"), 1)
    assert.strictEqual(reads("/system/agents"), 0)
  }))
