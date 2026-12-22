/** Preview writes refuse what the server refuses. */
import { assert, it } from "@effect/vitest"
import { defaultRetention } from "@envoyos/protocol/Retention"
import { Result } from "effect"

import { changeRetention, restorePoint, resumeCredentials } from "../../src/preview/actions/data.ts"
import { approveRun, retryRun } from "../../src/preview/actions/execution.ts"
import { castOf } from "../../src/preview/cast.ts"
import { previewId } from "../../src/preview/ids.ts"
import { makeWorld } from "../../src/preview/world/World.ts"

const world = makeWorld(castOf("household"), Date.UTC(2026, 11, 22, 9))

const refusal = (result: Result.Result<unknown, { readonly _tag: string }>) =>
  Result.isFailure(result) ? result.failure._tag : "applied"

// The tags each screen handles: Retention reloads on Conflict, Approvals and Backups show it, Runs shows Missing.
it("retention saves at the current revision and refuses a stale one", () => {
  const { revision } = world.data.retention

  assert.strictEqual(refusal(changeRetention.apply(world, revision, defaultRetention)), "applied")
  assert.strictEqual(refusal(changeRetention.apply(world, revision - 1, defaultRetention)), "Conflict")
})

it("an approval refuses a digest the owner did not review", () => {
  const approval = world.execution.approvals.find((each) => each.decision === null)!

  assert.strictEqual(refusal(approveRun.apply(world, approval.id, approval.digest)), "applied")
  assert.strictEqual(refusal(approveRun.apply(world, approval.id, "sha256:stale")), "Conflict")
})

it("a resume refuses a count that changed since the review, and nothing suspended", () => {
  const restored = Result.getOrThrow(restorePoint.apply(world)).world

  assert.strictEqual(refusal(resumeCredentials.apply(restored, "agent", 2)), "applied")
  assert.strictEqual(refusal(resumeCredentials.apply(restored, "agent", 1)), "Conflict")
  assert.strictEqual(refusal(resumeCredentials.apply(world, "agent", 2)), "Missing")
})

it("a retry refuses a completed run and an unknown one", () => {
  assert.strictEqual(refusal(retryRun.apply(world, previewId("run", 1))), "applied")
  assert.strictEqual(refusal(retryRun.apply(world, previewId("run", 2))), "Conflict")
  assert.strictEqual(refusal(retryRun.apply(world, previewId("run", 999_999))), "Missing")
})
