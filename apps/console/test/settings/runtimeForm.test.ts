/**
 * Tests the host runtime settings form.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { RuntimeSettingsForm } from "../../src/features/settings/model/hostSettingsForm.ts"

const issues = (input: typeof RuntimeSettingsForm.Encoded) => {
  const result = Schema.toStandardSchemaV1(RuntimeSettingsForm)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("rejects a refresh interval below the host minimum on that field", () => {
  assert.deepStrictEqual(issues({ refreshSeconds: "29", webhooks: "120", mcp: "120", installed: "1200" }), [
    ["refreshSeconds", "Expected a value between 30 and 300"]
  ])
})
