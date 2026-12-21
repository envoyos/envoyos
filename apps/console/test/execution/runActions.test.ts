import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { AsyncResult, AtomRegistry } from "effect/reactivity"

import { type PreviewSource, previewSourceAtom } from "../../src/atoms/preview.ts"
import { retryRun } from "../../src/features/execution/atoms/runs.ts"

const source: PreviewSource = {
  list: () => Effect.succeed([]),
  detail: () => Effect.succeed([]),
  write: () => () => Effect.void
}

it.effect("retrying one run leaves another run's retry untouched", () =>
  Effect.gen(function*() {
    const registry = AtomRegistry.make()
    registry.set(previewSourceAtom, source)
    registry.mount(retryRun("r1"))
    registry.mount(retryRun("r2"))

    registry.set(retryRun("r1"), { generation: 1 })
    yield* AtomRegistry.getResult(registry, retryRun("r1"), { suspendOnWaiting: true })

    assert.isTrue(AsyncResult.isSuccess(registry.get(retryRun("r1"))))
    assert.isTrue(AsyncResult.isInitial(registry.get(retryRun("r2"))))
  }))
