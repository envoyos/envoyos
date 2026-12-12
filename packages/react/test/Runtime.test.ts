import { assert, it } from "@effect/vitest"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Deferred, Effect } from "effect"
import { Reactivity } from "effect/reactivity"

import { createRuntime } from "../src/Runtime.tsx"

it.effect("loader and screen share a read until a newer resource revision arrives", () => Effect.gen(function*() {
  const scope = { principal: "owner", app: "studio", grantRevision: "1" }
  const runtime = createRuntime(scope)
  let calls = 0
  const query = runtime.query("file", () => Effect.sync(() => ++calls))
  const route = query("report")
  const release = runtime.registry.mount(route.atom)

  assert.strictEqual(yield* route.preload, 1)
  assert.strictEqual(yield* query("report").preload, 1)

  route.invalidate(2)
  route.invalidate(2)
  assert.strictEqual(yield* route.preload, 2)
  assert.strictEqual(calls, 2)

  release()
  runtime.revoke()

  assert.isTrue((yield* Effect.exit(route.preload))._tag === "Failure")
}))

it.effect("revoking the grant interrupts a pending write", () => Effect.gen(function*() {
  const runtime = createRuntime({ principal: "owner", app: "studio", grantRevision: "1" })
  const started = yield* Deferred.make<string>()
  const stopped = yield* Deferred.make<void>()

  const command = runtime.mutation((name: string) =>
    Deferred.succeed(started, name).pipe(
      Effect.andThen(Effect.never),
      Effect.onInterrupt(() => Deferred.succeed(stopped, undefined))
    )
  )

  runtime.registry.mount(command.atom)
  runtime.registry.set(command.atom, "report")

  assert.strictEqual(yield* Deferred.await(started), "report")

  runtime.revoke()

  yield* Deferred.await(stopped)
}))

it.effect("a schedule write refreshes its lists and detail, while reconnect refreshes every live resource", () =>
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

    yield* reactivity.invalidate(queryKeys.reconnect)

    assert.deepEqual([...invalidated].sort(), ["current", "other", "runs", "schedules"])
  }))
