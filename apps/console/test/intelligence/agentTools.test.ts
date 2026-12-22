/**
 * Tests how the agent editor offers provided operations as tools and saves them as tagged grants.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import { type Application, operationsFor, sameGrant } from "../../src/features/intelligence/model/agentAccess.ts"
import { agentForm } from "../../src/features/intelligence/model/agentForm.ts"

const tide: Application = {
  id: "5a3b8f62-6f0c-4a1d-9d43-0f1b2c3d4e5f",
  name: "Tide",
  installed: true,
  tools: false,
  operations: [{
    _tag: "operation",
    app: "drive",
    operation: "save_file",
    version: 1,
    title: "Save a file",
    description: "Attach exported reports to Drive",
    risk: "write"
  }],
  templates: []
}

const values = {
  name: "exporter",
  instructions: "Save the weekly report",
  profile: "drafting",
  privacy: "internal",
  setup: [],
  spend: "0.05",
  turns: "5",
  calls: "2",
  tokens: "1024",
  seconds: "120"
}

describe("Agent tools from provided operations", () => {
  it("saves a chosen operation as an operation grant with tool calls enabled", () => {
    const [choice] = operationsFor(tide)
    if (!choice) return assert.fail("No operation was offered")

    const request = Schema.decodeUnknownSync(agentForm({ app: tide.id, previous: undefined, initial: undefined }))({
      ...values,
      grants: [choice.grant]
    })

    assert.deepStrictEqual(request.definition.grants, [{
      _tag: "operation",
      app: "drive",
      operation: "save_file",
      version: 1
    }])
    assert.strictEqual(request.definition.maxTools, 2)
  })

  it("treats another version, or a connected-account grant, as a different tool", () => {
    const grant = { _tag: "operation", app: "drive", operation: "save_file", version: 1 } as const

    assert.isTrue(sameGrant(grant, { ...grant }))
    assert.isFalse(sameGrant(grant, { ...grant, version: 2 }))
    assert.isFalse(sameGrant(grant, {
      _tag: "connection",
      binding: "5a3b8f62-6f0c-4a1d-9d43-0f1b2c3d4e5f",
      revision: 1,
      target: "drive",
      operation: "save_file"
    }))
  })
})
