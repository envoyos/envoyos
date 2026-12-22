/**
 * Tests the file name of a shared document download.
 */
import { assert, it } from "@effect/vitest"

import { downloadName } from "../src/features/share/model/presentation.ts"

it("names a text download after the document title", () => {
  assert.strictEqual(downloadName("Trip plan"), "Trip plan.txt")
  assert.strictEqual(downloadName("Q3: costs/plan?"), "Q3 costs plan.txt")
  assert.strictEqual(downloadName("..hidden.."), "hidden.txt")
  assert.strictEqual(downloadName("a".repeat(150)), "a".repeat(100) + ".txt")
  assert.strictEqual(downloadName(" /\t\u0007 "), "shared.txt")
  assert.strictEqual(downloadName(undefined), "shared.txt")
})
