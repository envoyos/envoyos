/**
 * The provider fixture enforces its call cap through a simulated outage.
 */
import { assert, it } from "@effect/vitest"
import { Effect } from "effect"

import { provider } from "../src/Fixtures.ts"

it.effect("concurrent provider attempts respect the cap through an outage", () => Effect.gen(function*() {
  const model = yield* provider(2)
  yield* model.outage(true)
  assert.strictEqual((yield* Effect.flip(model.call(Effect.void)))._tag, "Unavailable")
  yield* model.outage(false)
  let calls = 0
  const attempt = model.call(Effect.sync(() => ++calls)).pipe(
    Effect.match({ onSuccess: () => "ok", onFailure: (error) => error._tag })
  )
  const outcomes = yield* Effect.all([attempt, attempt], { concurrency: "unbounded" })
  assert.deepStrictEqual(outcomes.sort(), ["QuotaExceeded", "ok"])
  assert.strictEqual(calls, 1)
  assert.strictEqual(yield* model.remaining, 0)
}))
