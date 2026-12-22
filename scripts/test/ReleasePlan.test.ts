/**
 * Release planning: the channel each version publishes to and the earlier releases it records.
 */
import { assert, it } from "@effect/vitest"

import { planRelease } from "../distribution/ReleasePlan.ts"

it("advances the selected release from numbered betas through candidates to stable", () => {
  const history = [
    { tag_name: "v0.0.1-beta.9", body: "Preview" },
    { tag_name: "channels", body: null },
    { tag_name: "v0.0.1-beta.10", body: "Another preview" }
  ]
  const candidates = [...history, { tag_name: "v0.0.1-rc.1", body: "Candidate" }]
  const released = [...candidates, { tag_name: "v0.0.1", body: "First release" }]

  assert.strictEqual(planRelease([], "0.0.1-beta.0").channel, "beta")
  assert.strictEqual(planRelease(history, "0.0.1-rc.0").channel, "rc")
  assert.strictEqual(planRelease(candidates, "0.0.1-rc.3").prior.beta, "0.0.1-beta.10")
  assert.strictEqual(planRelease(candidates, "0.0.1").channel, "stable")
  assert.deepStrictEqual(planRelease(released, "0.0.2").stable, [{ version: "0.0.1", notes: "First release" }])

  for (const invalid of ["0.0.1-beta.09", "0.0.1-rc.01", "0.0.1-beta.11", "0.0.1-rc.1", "1.0.0-dev.1"]) {
    assert.throws(() => planRelease(candidates, invalid))
  }
  assert.throws(() => planRelease(released, "0.0.1"))
})
