import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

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
