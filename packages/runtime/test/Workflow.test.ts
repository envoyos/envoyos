/**
 * Workflow steps: the input digest the host deduplicates on, and how a failed step settles in the journal.
 */
import { assert, describe, it } from "@effect/vitest"
import type { JournalAction } from "@envoyos/sdk/Jobs"
import { Cause, Data, Effect, Exit, Schema } from "effect"

import { deduplicated, external, journal, step, StepFailure } from "../src/Workflow.ts"

class ProviderDown extends Data.TaggedError("ProviderDown") {}

// Answer every Begin with Execute and record each action the step sends to the host.
const recorded = Effect.fnUntraced(function*<A, E, R>(effect: Effect.Effect<A, E, R>) {
  const actions: Array<typeof JournalAction.Type> = []
  const exit = yield* Effect.exit(effect).pipe(
    Effect.provideService(journal, (action) =>
      Effect.sync(() => {
        actions.push(action)

        return action._tag === "Begin" ? { _tag: "Execute", key: "run-key" } : { _tag: "Recorded", result: null }
      }))
  )

  return { actions, exit }
})

const beginDigest = (input: Schema.Json) =>
  recorded(step("batch", input, Schema.Null, Effect.succeed(null))).pipe(
    Effect.map(({ actions }) => actions[0]?._tag === "Begin" ? actions[0].digest : undefined)
  )

describe("Workflow.step", () => {
  it.effect("digests the input independent of object key order but not of array order", () =>
    Effect.gen(function*() {
      const ordered = yield* beginDigest({ a: { c: 3, d: [2, 1] }, b: 1 })
      const shuffled = yield* beginDigest({ b: 1, a: { d: [2, 1], c: 3 } })
      const reordered = yield* beginDigest({ a: { c: 3, d: [1, 2] }, b: 1 })

      // SHA-256 of {"a":{"c":3,"d":[2,1]},"b":1}
      assert.strictEqual(ordered, "d21c2213e78806496ecdb699313e5515d61858241350d082a61809ea3fbfcb13")
      assert.strictEqual(shuffled, ordered)
      assert.notStrictEqual(reordered, ordered)
    }))
})

describe("Workflow failures", () => {
  it.effect("pauses an external send that failed for an unknown reason as uncertain", () =>
    Effect.gen(function*() {
      const { actions } = yield* recorded(external("send", {}, Effect.fail(new ProviderDown())))

      assert.deepStrictEqual(actions.at(-1), { _tag: "Stop", name: "send", reason: "uncertain" })
    }))

  it.effect("stops a classified failure with its own reason", () =>
    Effect.gen(function*() {
      const { actions } = yield* recorded(external("send", {}, Effect.fail(new StepFailure({ reason: "refused" }))))

      assert.deepStrictEqual(actions.at(-1), { _tag: "Stop", name: "send", reason: "refused" })
    }))

  it.effect("leaves an unclassified deduplicated failure to replay with its key, without stopping", () =>
    Effect.gen(function*() {
      const { actions, exit } = yield* recorded(
        deduplicated("charge", {}, Schema.Null, () => Effect.fail(new ProviderDown()))
      )

      assert.deepStrictEqual(actions.map((action) => action._tag), ["Begin"])
      assert.isTrue(Exit.isFailure(exit) && Cause.squash(exit.cause) instanceof ProviderDown)
    }))
})
