/** Run actions keep each run's state apart. */
import { assert, it } from "@effect/vitest"
import { apiConnectionAtom } from "@envoyos/client/Connection"
import { Effect } from "effect"
import { AsyncResult, AtomRegistry } from "effect/reactivity"

import { retryRun } from "../../src/features/execution/atoms/runs.ts"

const first = "00000000-0000-4000-8000-000000000001"
const second = "00000000-0000-4000-8000-000000000002"
const started = "00000000-0000-4000-8000-000000000003"

const run = {
  id: started,
  app: "tide",
  job: "sync",
  version: 1,
  status: "queued",
  journaled: false,
  created: 0,
  updated: 0,
  deadline: 0,
  due: 0,
  priority: 0,
  generation: 2,
  progress: 0,
  sequence: 0,
  failures: 0,
  failure: null,
  output: null,
  parent: null
}

it.effect("retrying one run leaves another run's retry untouched", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    registry.set(apiConnectionAtom, {
      _tag: "Preview",
      fetch: () => Promise.resolve(Response.json(run))
    })
    registry.mount(retryRun(first))
    registry.mount(retryRun(second))

    registry.set(retryRun(first), { generation: 1 })
    const id = yield* AtomRegistry.getResult(registry, retryRun(first), { suspendOnWaiting: true })

    assert.strictEqual(id, started)
    assert.isTrue(AsyncResult.isInitial(registry.get(retryRun(second))))
  }))
