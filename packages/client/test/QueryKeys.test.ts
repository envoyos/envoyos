/**
 * Query keys: a write invalidates its own resource, and a reconnect invalidates every resource.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { Reactivity } from "effect/reactivity"

import { queryKeys } from "../src/QueryKeys.ts"

it.effect("a write refreshes only its own resource, while reconnect refreshes every resource", () =>
  Effect.gen(function*() {
    const reactivity = yield* Reactivity.make
    const invalidated = new Set<string>()
    const subscriptions = {
      schedules: queryKeys.schedules.list,
      current: queryKeys.schedules.detail("daily"),
      other: queryKeys.schedules.detail("weekly"),
      runs: queryKeys.runs.list
    }
    for (const [name, keys] of Object.entries(subscriptions)) {
      reactivity.registerUnsafe(keys, () => invalidated.add(name))
    }

    yield* reactivity.invalidate(queryKeys.schedules.changed("daily"))

    assert.deepEqual([...invalidated].sort(), ["current", "schedules"])
    invalidated.clear()

    yield* reactivity.invalidate(queryKeys.runs.changed("r1"))

    assert.deepEqual([...invalidated], ["runs"])
    invalidated.clear()

    yield* reactivity.invalidate(queryKeys.reconnect)

    assert.deepEqual([...invalidated].sort(), ["current", "other", "runs", "schedules"])
  }))
