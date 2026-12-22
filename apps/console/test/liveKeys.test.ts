/** Which reads a live event refreshes. */
import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Reactivity } from "effect/reactivity"

import { hintKeys } from "../src/lib/liveKeys.ts"

const subscriptions = {
  runs: queryKeys.runs.list,
  r1: queryKeys.runs.detail("r1"),
  r2: queryKeys.runs.detail("r2"),
  schedules: queryKeys.schedules.list,
  webhook: queryKeys.webhooks.detail("w1")
}

const invalidatedBy = Effect.fnUntraced(function*(message: Parameters<typeof hintKeys>[0]) {
  const reactivity = yield* Reactivity.make
  const invalidated = new Set<string>()
  for (const [name, keys] of Object.entries(subscriptions)) {
    reactivity.registerUnsafe(keys, () => invalidated.add(name))
  }

  yield* reactivity.invalidate(hintKeys(message))

  return [...invalidated].sort()
})

it.effect("a run hint refreshes the runs list and that run only", () =>
  Effect.gen(function*() {
    const hint = { app: "system", resource: "run", id: "r1", revision: 3, name: "workflow.run.updated" }

    assert.deepStrictEqual(yield* invalidatedBy(hint), ["r1", "runs"])
  }))

it.effect("a stream refresh and an unknown resource kind refresh every resource", () =>
  Effect.gen(function*() {
    const unknown = { app: "system", resource: "photo", id: "p1", revision: 1, name: "photo.updated" }
    const everything = ["r1", "r2", "runs", "schedules", "webhook"]

    assert.deepStrictEqual(yield* invalidatedBy({ refresh: true }), everything)
    assert.deepStrictEqual(yield* invalidatedBy(unknown), everything)
  }))
