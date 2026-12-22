/**
 * How expectFailure matches, rejects and passes through failures.
 */
import { assert, describe, it } from "@effect/vitest"
import { Cause, Data, Effect, Exit } from "effect"

import { expectFailure, FailureMismatch } from "../src/Failures.ts"

class Refused extends Data.TaggedError("Refused")<{ readonly reason: "Denied" | "Stale"; readonly at: number }> {}
class Missing extends Data.TaggedError("Missing")<{}> {}

const refuse = (reason: "Denied" | "Stale"): Effect.Effect<number, Refused | Missing> =>
  Effect.fail(new Refused({ reason, at: 1 }))

const mismatch = Effect.fnUntraced(function*<A>(effect: Effect.Effect<A>) {
  const exit = yield* Effect.exit(effect)
  const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined

  assert.instanceOf(defect, FailureMismatch)
})

describe("expectFailure", () => {
  it.effect("returns the failure that matches the tag and fields", () =>
    Effect.gen(function*() {
      const failure = yield* refuse("Denied").pipe(expectFailure({ _tag: "Refused", reason: "Denied" }))

      assert.strictEqual(failure.at, 1)

      const dataFirst = yield* expectFailure(refuse("Stale"), { _tag: "Refused" })

      assert.strictEqual(dataFirst.reason, "Stale")
    }))

  it.effect("dies with FailureMismatch on a different field, a different tag or success", () =>
    Effect.gen(function*() {
      yield* mismatch(refuse("Stale").pipe(expectFailure({ _tag: "Refused", reason: "Denied" })))
      yield* mismatch(refuse("Denied").pipe(expectFailure({ _tag: "Missing" })))

      const succeeds: Effect.Effect<number, Missing> = Effect.succeed(1)

      yield* mismatch(succeeds.pipe(expectFailure({ _tag: "Missing" })))
    }))

  it.effect("matches string failures exactly or by pattern", () =>
    Effect.gen(function*() {
      const failure = yield* Effect.fail("Bucket mismatch: other").pipe(expectFailure(/^Bucket mismatch/))

      assert.strictEqual(failure, "Bucket mismatch: other")

      yield* Effect.fail("Denied").pipe(expectFailure("Denied"))
      yield* mismatch(Effect.fail("Denied.").pipe(expectFailure("Denied")))

      const mixed: Effect.Effect<number, string | Missing> = Effect.fail("Wrong cluster.")
      const message: string = yield* mixed.pipe(expectFailure("Wrong cluster."))

      assert.strictEqual(message, "Wrong cluster.")

      yield* mismatch(mixed.pipe(expectFailure({ _tag: "Missing" })))
    }))

  it.effect("lets defects through unchanged", () =>
    Effect.gen(function*() {
      const exit = yield* Effect.exit(
        Effect.die("boom").pipe(Effect.andThen(refuse("Denied")), expectFailure({ _tag: "Refused" }))
      )

      assert.strictEqual(Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined, "boom")
    }))

  it("rejects a tag or field the effect cannot fail with", () => {
    // @ts-expect-error "Absent" is not a failure of this effect.
    const dataLast: Effect.Effect<unknown> = refuse("Denied").pipe(expectFailure({ _tag: "Absent" }))

    // @ts-expect-error "Expired" is not a reason of Refused.
    const dataFirst: Effect.Effect<unknown> = expectFailure(refuse("Denied"), { _tag: "Refused", reason: "Expired" })

    assert.isDefined(dataLast)
    assert.isDefined(dataFirst)
  })
})
