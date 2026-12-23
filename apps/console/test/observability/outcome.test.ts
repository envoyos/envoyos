/** Signal outcomes from log levels, states and status codes. */
import { assert, it } from "@effect/vitest"

import { outcome, outcomeKind } from "../../src/features/observability/model/outcome.ts"

it.each(
  [
    ["error", "failed"],
    ["ERROR", "failed"],
    ["failed", "failed"],
    ["fatal", "failed"],
    ["2", "failed"],
    ["warn", "warning"],
    ["WARNING", "warning"],
    ["info", "ok"],
    ["completed", "ok"],
    ["1", "ok"],
    ["12", "ok"],
    ["warnings", "ok"],
    ["", "ok"]
  ] as const
)("classifies the outcome %j as %s", (value, expected) => {
  assert.strictEqual(outcome(value), expected)
})

it("marks the Result cell with the same rule as the bar colour", () => {
  assert.strictEqual(outcomeKind("2"), "failed")
  assert.strictEqual(outcomeKind("STATUS_CODE_ERROR"), "failed")
  assert.strictEqual(outcomeKind("warn"), "warning")
  assert.strictEqual(outcomeKind("completed"), "success")
})
