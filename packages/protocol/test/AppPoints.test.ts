import { assert, describe, it } from "@effect/vitest"

import { restoreActive, restoreBytes, type RestoreReceipt } from "../src/AppPoints.ts"

describe("restoreActive", () => {
  it.each<[typeof RestoreReceipt.Type["stage"], boolean]>([
    ["checking", true],
    ["frozen", true],
    ["copying", true],
    ["swapping", true],
    ["migrating", true],
    ["reconciling", true],
    ["verifying", true],
    ["activating", true],
    ["recovering", true],
    ["blocked", true],
    ["complete", false],
    ["recovered", false]
  ])("keeps the application locked at %s: %s", (stage, locked) => {
    assert.strictEqual(restoreActive(stage), locked)
  })
})

describe("restoreBytes", () => {
  it("reserves the safety copy, the larger of both databases twice, and 64 MiB", () => {
    assert.strictEqual(restoreBytes(1000, 3000), 67_115_864)
    assert.strictEqual(restoreBytes(3000, 1000), 67_117_864)
  })
})
