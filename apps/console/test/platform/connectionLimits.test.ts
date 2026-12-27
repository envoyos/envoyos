/**
 * Tests the resource limits form of a managed app against the available capacity.
 */
import { assert, it } from "@effect/vitest"
import { Schema } from "effect"

import { connectionLimitsForm } from "../../src/features/platform/model/connectionLimitsForm.ts"

const form = connectionLimitsForm({ minimum: 2, allowance: 4, current: { cpu: 1, memoryMiB: 512, connections: 3 } })

const issues = (input: { cpu: number | null; memoryMiB: number | null; connections: number | null }) => {
  const result = Schema.toStandardSchemaV1(form)["~standard"].validate(input)
  if (result instanceof Promise || !result.issues) return []

  return result.issues.map((issue) => [issue.path?.join("."), issue.message])
}

it("fails on connections when a raise exceeds the available capacity", () => {
  assert.deepStrictEqual(issues({ cpu: 1, memoryMiB: 512, connections: 6 }), [
    ["connections", "Your server can give this app at most 4."]
  ])
})

it("accepts a raise within the allowance", () => {
  assert.deepStrictEqual(issues({ cpu: 1.5, memoryMiB: 512, connections: 4 }), [])
})

it("names each limit that is missing or out of range", () => {
  assert.deepStrictEqual(issues({ cpu: 0.3, memoryMiB: null, connections: 3 }), [
    ["cpu", "Enter 0.25 to 32 CPU cores in steps of 0.25."],
    ["memoryMiB", "Enter 128 to 65,536 MB."]
  ])
})
