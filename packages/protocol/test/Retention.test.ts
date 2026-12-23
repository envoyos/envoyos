import { assert, describe, it } from "@effect/vitest"
import { defaultRetention, RetentionPolicy } from "@envoyos/protocol/Retention"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, Schema } from "effect"

describe("RetentionPolicy", () => {
  const decode = Schema.decodeUnknownEffect(RetentionPolicy)

  it.effect("refuses keeping runs for less time than activity", () =>
    Effect.gen(function*() {
      assert.deepInclude(yield* decode({ ...defaultRetention, activity: 90, runs: 90 }), { activity: 90, runs: 90 })

      const issue = yield* decode({ ...defaultRetention, activity: 120, runs: 90 }).pipe(
        expectFailure({ _tag: "SchemaError" })
      )
      assert.include(issue.message, "Keep runs at least as long as activity")
    }))
})
