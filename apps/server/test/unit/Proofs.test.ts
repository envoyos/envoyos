/**
 * The proofs an installed run is stored under, and which of them wait for the owner.
 */
import { assert, describe, it } from "@effect/vitest"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import type { Provided } from "@envoyos/sdk/Operations"
import {
  AgentProof,
  AppCallProof,
  approvalRequired,
  AutomationProof,
  EventProof,
  HomeProof,
  IntentProof,
  type Proof,
  proofOf,
  ScheduleProof,
  TelegramProof,
  ToolProof
} from "@envoyos/workflows/Installed"
import { randomUUID } from "node:crypto"

const caller = InstallationId.make(randomUUID())
const operation = { name: "save", version: 1 }

const proofs: ReadonlyArray<Proof> = [
  ScheduleProof.make({ schedule: randomUUID(), revision: 1, scheduledAt: null }),
  TelegramProof.make({ link: randomUUID() }),
  AutomationProof.make({ automation: randomUUID(), step: 0, operation }),
  ToolProof.make({ client: randomUUID(), tool: "notes.save", operation, write: false, changes: "allow" }),
  AppCallProof.make({ caller, link: randomUUID(), linkRevision: 1, operation, write: false, chain: [caller] }),
  EventProof.make({ link: randomUUID(), linkRevision: 1, event: randomUUID(), chain: [] }),
  IntentProof.make({ intent: randomUUID() }),
  AgentProof.make({ run: randomUUID(), step: 0, caller, link: randomUUID(), linkRevision: 1, operation, write: false }),
  HomeProof.make({ operation: "save", version: 1 })
]

const read: Provided = {
  ...operation,
  job: "item.save",
  title: "Save",
  description: "Saves an item",
  risk: "read",
  audiences: ["apps", "agents", "automations", "mcp", "home"]
}

const always: Provided = { ...read, approval: "always" }

const tagged = (tag: Proof["_tag"]) => proofs.find((proof) => proof._tag === tag)!

describe("Run proofs", () => {
  it("reads each stored proof only as its own kind", () => {
    for (const proof of proofs) {
      const stored = JSON.parse(JSON.stringify(proof))

      assert.strictEqual(proofOf(stored)?._tag, proof._tag)
      for (const other of proofs.filter((item) => item._tag !== proof._tag)) {
        assert.notStrictEqual(proofOf({ ...stored, _tag: other._tag })?._tag, proof._tag)
      }
    }
  })

  it("reads an untagged checkpoint as no proof", () => {
    assert.isUndefined(proofOf({ link: randomUUID() }))
    assert.isUndefined(proofOf({ automation: randomUUID(), step: 0 }))
    assert.isUndefined(proofOf({ ...tagged("AppCallProof"), operation: "save@1" }))
  })

  it("asks the owner for an operation that always asks, whatever the caller's link allows", () => {
    for (const tag of ["AppCallProof", "AgentProof", "AutomationProof", "ToolProof"] as const) {
      assert.isTrue(approvalRequired(tagged(tag), "allow", always), tag)
      assert.isFalse(approvalRequired(tagged(tag), "allow", read), tag)
      assert.isTrue(approvalRequired(tagged(tag), "allow", undefined), tag + " without its operation")
    }
  })

  it("asks for an `ask` link, an agent's write and the write of an MCP client that must ask", () => {
    assert.isTrue(approvalRequired(tagged("AppCallProof"), "ask", read))
    assert.isTrue(approvalRequired(tagged("AppCallProof"), undefined, read))
    assert.isTrue(approvalRequired({ ...tagged("AgentProof"), write: true } as Proof, "allow", read))
    assert.isTrue(approvalRequired({ ...tagged("ToolProof"), write: true, changes: "ask" } as Proof, undefined, read))
  })

  it("lets the write of an MCP client run when its owner allowed changes, unless the operation always asks", () => {
    const write = { ...tagged("ToolProof"), write: true, changes: "allow" } as Proof

    assert.isFalse(approvalRequired(write, undefined, read))
    assert.isTrue(approvalRequired(write, undefined, always))
  })

  it("never asks for the app's own work or the owner's own action", () => {
    for (const tag of ["ScheduleProof", "TelegramProof", "EventProof", "HomeProof", "IntentProof"] as const) {
      assert.isFalse(approvalRequired(tagged(tag), undefined, always), tag)
    }
    assert.isFalse(approvalRequired(undefined, undefined, always))
  })
})
