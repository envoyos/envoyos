/**
 * Tests how MCP consent pins app and account permissions.
 */
import { assert, describe, it } from "@effect/vitest"

import type { AgentBinding } from "../../src/features/intelligence/model/agentAccess.ts"
import { applicationPermissions, connectedPermissions } from "../../src/features/intelligence/model/mcpPermissions.ts"

const binding = "5a3b8f62-6f0c-4a1d-9d43-0f1b2c3d4e5f"

const gmail: AgentBinding = {
  id: binding,
  app: "journal",
  slot: "inbox",
  provider: "google",
  target: "owner@example.com",
  revision: 3,
  active: true,
  operations: ["google.gmail.messages.list", "google.gmail.drafts.create"]
}

const bindings: ReadonlyArray<AgentBinding> = [
  gmail,
  {
    id: "6b4c9a73-7a1d-4b2e-8e54-1a2c3d4e5f60",
    app: "journal",
    slot: "files",
    provider: "google",
    target: "owner@example.com",
    revision: 1,
    active: false,
    operations: ["google.drive.files.get"]
  },
  {
    id: "not-a-binding",
    app: "journal",
    slot: "chat",
    provider: "slack",
    target: "team",
    revision: 1,
    active: true,
    operations: ["slack.chat.post"]
  }
]

describe("MCP permissions", () => {
  it("offers one grant per operation of each active binding, pinned to the reviewed revision", () => {
    const permissions = connectedPermissions(bindings)

    assert.deepStrictEqual(permissions.map(({ grant }) => grant), [
      { app: "journal", binding, revision: 3, target: "owner@example.com", operation: "google.gmail.messages.list" },
      { app: "journal", binding, revision: 3, target: "owner@example.com", operation: "google.gmail.drafts.create" }
    ])
    assert.deepStrictEqual(permissions.map(({ title }) => title), ["List Gmail messages", "Create a Gmail draft"])
  })

  it("keys each grant by binding, revision, target and operation", () => {
    const keys = connectedPermissions(bindings).map(({ key }) => key)
    const changed = connectedPermissions([{ ...gmail, revision: 4 }]).map(({ key }) => key)

    assert.strictEqual(new Set(keys).size, keys.length)
    assert.isFalse(changed.some((key) => keys.includes(key)))
  })

  it("pins app capabilities to their release and marks writes", () => {
    const permissions = applicationPermissions([
      { app: "journal", name: "journal.entries.search", revision: 2, kind: "Tool", access: "read", description: "" },
      {
        app: "journal",
        name: "journal.resource.entry",
        revision: 2,
        kind: "Resource",
        access: "write",
        description: ""
      }
    ])

    assert.deepStrictEqual(
      permissions.map(({ key, title, write }) => ({ key, title, write })),
      [
        { key: "journal/2/journal.entries.search", title: "Entries search", write: false },
        { key: "journal/2/journal.resource.entry", title: "Entry", write: true }
      ]
    )
  })
})
