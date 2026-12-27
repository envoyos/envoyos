/**
 * Tests how MCP consent pins app and account permissions.
 */
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

import type { AgentBinding } from "../../src/features/intelligence/model/agentAccess.ts"
import { initialConsent, mcpClientForm } from "../../src/features/intelligence/model/mcpClientForm.ts"
import {
  applicationPermissions,
  connectedPermissions,
  permissionCount,
  permissionGroups,
  reachSentence
} from "../../src/features/intelligence/model/mcpPermissions.ts"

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

const catalogue = [
  { name: "google.gmail.messages.list", description: "Lists messages", risk: "read" },
  { name: "google.gmail.drafts.create", description: "Creates a draft", risk: "write" }
]

const item = (name: string, kind: "Tool" | "Skill", access: "read" | "write", app = "journal") => ({
  app,
  name,
  revision: app === "system" ? 0 : 2,
  kind,
  access,
  description: ""
})

const native = applicationPermissions([
  item("system.apps", "Tool", "read", "system"),
  item("journal.search", "Tool", "read"),
  item("journal.save", "Tool", "write"),
  item("journal.skill.daily", "Skill", "read")
])

describe("MCP permissions", () => {
  it("offers one grant per operation of each active binding, pinned to the reviewed revision", () => {
    const permissions = connectedPermissions(bindings, catalogue)

    assert.deepStrictEqual(permissions.map(({ grant }) => grant), [
      { app: "journal", binding, revision: 3, target: "owner@example.com", operation: "google.gmail.messages.list" },
      { app: "journal", binding, revision: 3, target: "owner@example.com", operation: "google.gmail.drafts.create" }
    ])
    assert.deepStrictEqual(permissions.map(({ title }) => title), ["List Gmail messages", "Create a Gmail draft"])
    assert.deepStrictEqual(permissions.map(({ write }) => write), [false, true])
  })

  it("keys each grant by binding, revision, target and operation", () => {
    const keys = connectedPermissions(bindings, catalogue).map(({ key }) => key)
    const changed = connectedPermissions([{ ...gmail, revision: 4 }], catalogue).map(({ key }) => key)

    assert.strictEqual(new Set(keys).size, keys.length)
    assert.isFalse(changed.some((key) => keys.includes(key)))
  })

  it("groups permissions per app and account, and counts what each group holds", () => {
    const groups = permissionGroups(native, connectedPermissions(bindings, catalogue))

    assert.deepStrictEqual(groups.map((group) => [group.key, permissionCount(group)]), [
      ["system", "1 tool"],
      ["journal", "2 tools and 1 guide"],
      [binding, "2 tools"]
    ])
  })

  it("says what the client can change and what it can only read", () => {
    assert.strictEqual(
      reachSentence("Claude", { changes: ["Journal"], reads: ["EnvoyOS"] }),
      "Claude can read and change Journal, and read EnvoyOS."
    )
    assert.strictEqual(reachSentence("Claude", { changes: [], reads: ["EnvoyOS"] }), "Claude can only read EnvoyOS.")
  })

  it("opens with every app allowed to change things, and no connected account", () => {
    const context = { native, connected: connectedPermissions(bindings, catalogue) }

    assert.deepStrictEqual(Schema.decodeSync(mcpClientForm(context))(initialConsent(context)), {
      ongoing: true,
      discovery: "dynamic",
      system: ["system.apps"],
      changes: "allow",
      scopes: [{
        app: "journal",
        resources: false,
        prompts: false,
        revision: 2,
        content: ["journal.skill.daily"],
        tools: ["journal.search", "journal.save"],
        native: "write"
      }],
      grants: []
    })
  })

  it("registers a client without a change as one that must ask", () => {
    const context = { native, connected: [] }
    const selected = native.filter(({ write }) => !write).map(({ key }) => key)

    assert.containsSubset(Schema.decodeSync(mcpClientForm(context))({ selected, changes: "allow" }), {
      changes: "ask",
      scopes: [{ native: "read" }]
    })
  })
})
