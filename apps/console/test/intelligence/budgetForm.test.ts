/**
 * Tests how the budget dialog decodes its fields and reports problems.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { budgetForm } from "../../src/features/intelligence/model/budgetForm.ts"

const values = {
  app: "notes",
  agent: "",
  provider: "",
  role: "",
  model: "",
  period: "month",
  limit: "12.5",
  notifyOnly: false,
  paused: false,
  requests: "",
  tokens: "",
  notifyAt: "80",
  perRequest: ""
}

const issues = (schema: ReturnType<typeof budgetForm>, input: typeof values) => {
  const result = Schema.toStandardSchemaV1(schema)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("decodes the dialog's text to a budget in microdollars without empty scopes", () => {
  assert.deepStrictEqual(Schema.decodeSync(budgetForm())(values), {
    period: "month",
    limit: 12_500_000,
    notifyOnly: false,
    paused: false,
    app: "notes",
    notifyAt: 80
  })
})

it("puts each problem on the field that caused it", () => {
  const duplicate = budgetForm((row) => row.app === "notes")

  assert.deepStrictEqual(issues(budgetForm(), { ...values, limit: "12.1234567", notifyAt: "0" }), [
    ["limit", "Enter $0 to $1,000,000 with up to six decimals."],
    ["notifyAt", "Enter a percentage from 1 to 100, or leave it empty."]
  ])
  assert.deepStrictEqual(issues(duplicate, values), [
    ["period", "A budget already exists for this scope and period. Edit it from the table."]
  ])
})
