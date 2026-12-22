/**
 * Tests the new workflow form.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { flowForm, type FlowFormValues } from "../../src/features/connections/model/flowForm.ts"

const values: FlowFormValues = {
  name: "Daily inbox check",
  app: "notes",
  receipts: ["receipt-1", "receipt-2"],
  schedule: "manual",
  onFailure: "pause",
  background: true
}

const issues = (input: FlowFormValues) => {
  const result = Schema.toStandardSchemaV1(flowForm("flow-1"))["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("rejects a call chosen as two steps", () => {
  assert.deepStrictEqual(issues({ ...values, receipts: ["receipt-1", "receipt-1"] }), [
    ["receipts", "Each call can be one step only."]
  ])
})

it("rejects a workflow whose first step set no app", () => {
  assert.deepStrictEqual(issues({ ...values, app: "" }), [["app", "Choose a first step to set the app."]])
})
