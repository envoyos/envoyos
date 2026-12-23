/** Core's run failure codes and schedule skip reasons read as sentences, and a job's own text passes through. */
import { assert, it } from "@effect/vitest"

import { runFailure, skipReason } from "../../src/features/execution/model/runFailure.ts"

it.each(["Abandoned", "CancelRequested", "EffectUncertain"])("explains the %s failure", (code) => {
  assert.notStrictEqual(runFailure(code), code)
  assert.match(runFailure(code), /\.$/)
})

it("keeps a job's own failure text", () => {
  assert.strictEqual(runFailure("The job failed. Check the app's logs."), "The job failed. Check the app's logs.")
})

it("explains a schedule that paused after failing to start", () => {
  assert.include(skipReason("Failed to start"), "resume the schedule")
  assert.strictEqual(skipReason("missed_window"), "Missed window")
})
