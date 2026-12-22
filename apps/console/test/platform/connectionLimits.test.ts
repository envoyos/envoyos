/**
 * Tests the resource limits form of a managed app against the available capacity.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { connectionLimitsForm } from "../../src/features/platform/model/connectionLimitsForm.ts"

const form = connectionLimitsForm({ minimum: 2, allowance: 4, current: { cpu: 1, memoryMiB: 512, connections: 3 } })

const issues = (input: { cpu: string; memoryMiB: string; connections: string }) => {
  const result = Schema.toStandardSchemaV1(form)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("fails on connections when a raise exceeds the available capacity", () => {
  assert.deepStrictEqual(issues({ cpu: "1", memoryMiB: "512", connections: "6" }), [
    ["connections", "This limit is more than the server can give. Lower it to 4 or free capacity first."]
  ])
})

it("accepts a raise within the allowance", () => {
  assert.deepStrictEqual(Schema.decodeSync(form)({ cpu: "1.5", memoryMiB: "512", connections: "4" }), {
    cpu: 1.5,
    memoryMiB: 512,
    connections: 4
  })
})
