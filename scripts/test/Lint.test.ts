import { describe, it } from "@effect/vitest"
import { RuleTester } from "oxlint/plugins-dev"

import noUncheckedFailure from "../lint/NoUncheckedFailure.ts"

// RuleTester only accepts its test runner through these static setters.
// oxlint-disable-next-line landmines/no-imported-mutation
RuleTester.describe = describe
// oxlint-disable-next-line landmines/no-imported-mutation
RuleTester.it = it

const unchecked = [{ messageId: "unchecked" }]

new RuleTester().run("no-unchecked-failure", noUncheckedFailure, {
  valid: [
    "function* f() { const error = yield* Effect.flip(run()) }",
    "function* f() { yield* run().pipe(expectFailure({ _tag: \"X\" })) }",
    "function* f() { assert.strictEqual((yield* Effect.flip(run()))._tag, \"X\") }",
    "function* f() { yield* run().pipe(Effect.flip, Effect.map(check)) }",
    "assert.isFalse(Exit.isFailure(exit))"
  ],
  invalid: [
    { code: "function* f() { yield* Effect.flip(run()) }", errors: unchecked },
    { code: "function* f() { yield* run().pipe(Effect.provide(layer), Effect.flip) }", errors: unchecked },
    { code: "function* f() { assert.isTrue(yield* Effect.isFailure(run())) }", errors: unchecked },
    { code: "function* f() { assert.ok(yield* Effect.isFailure(run())) }", errors: unchecked },
    { code: "assert.isTrue(Exit.isFailure(exit))", errors: unchecked },
    { code: "assertTrue(Result.isFailure(result))", errors: unchecked }
  ]
})
