/**
 * Tests the binding form and its recipient list.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { bindingForm, type BindingFormValues } from "../../src/features/connections/model/bindingForm.ts"

const values: BindingFormValues = {
  connection: "0b0f6b52-8d1f-4a8e-9c1e-2d6f1b7a9c30",
  app: "notes",
  slot: "mail",
  kind: "mailbox",
  target: "inbox",
  operations: ["resend.emails.send"],
  daily: null,
  inputFields: "",
  outputFields: "",
  destinations: "",
  expiresAt: ""
}

const form = bindingForm({ environment: "production" }, 1_000)

const issues = (input: BindingFormValues) => {
  const result = Schema.toStandardSchemaV1(form)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("drops the empty entry a trailing comma leaves in the recipient list", () => {
  assert.deepStrictEqual(
    Schema.decodeSync(form)({ ...values, destinations: "owner@a.example, " }).policy,
    { destinations: ["owner@a.example"] }
  )
})

it("rejects a recipient list with no address on its field", () => {
  assert.deepStrictEqual(issues({ ...values, destinations: ", " }), [
    ["destinations", "Enter at least one recipient email, or leave it empty to allow all."]
  ])
})
