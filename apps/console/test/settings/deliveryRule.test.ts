/**
 * Tests the notification delivery rule form.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import {
  deliveryRuleForm,
  deliveryRuleValues,
  newRuleValues
} from "../../src/features/settings/model/deliveryRuleForm.ts"

const values = { ...deliveryRuleValues(undefined, false, "UTC"), category: "activity", channels: ["email" as const] }

const issues = (schema: ReturnType<typeof deliveryRuleForm>, input: typeof values) => {
  const result = Schema.toStandardSchemaV1(schema)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("rejects a new rule for a scope that already has one, on the category field", () => {
  const schema = deliveryRuleForm([{ app: "*", category: "activity" }])

  assert.deepStrictEqual(issues(schema, values), [["category", "This rule already exists. Edit it from the list."]])
})

it("decodes quiet hours that end before they start, across midnight", () => {
  const quiet = { ...values, quiet: true, start: "22:00", end: "07:00" }

  assert.deepStrictEqual(Schema.decodeSync(deliveryRuleForm())(quiet), {
    app: "*",
    category: "activity",
    rule: { channels: ["email"], timezone: "UTC", urgentBypass: false, quiet: { start: 1320, end: 420 } }
  })
})

it("starts a new rule with the quiet hours of the default rule, which would not apply to it otherwise", () => {
  const rule = { channels: [], timezone: "Asia/Kolkata", urgentBypass: true, quiet: { start: 1320, end: 420 } }
  const inherited = newRuleValues({ app: "*", category: "*", rule }, "UTC")

  assert.deepStrictEqual(
    Schema.decodeSync(deliveryRuleForm())({ ...inherited, app: "journal", category: "activity", channels: ["email"] }),
    { app: "journal", category: "activity", rule: { ...rule, channels: ["email"] } }
  )
})
