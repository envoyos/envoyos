import { assert, describe, it } from "@effect/vitest"
import { JobOperation, jobOperations, requiredCapability } from "@envoyos/sdk/Capability"
import { Command } from "@envoyos/sdk/Jobs"

describe("Capability", () => {
  it("reads the operations a job may call from the same table as sessions", () => {
    const [, , , , service] = Command.fields.operation.members

    assert.strictEqual(service.fields.capability, JobOperation)
    assert.includeMembers(
      [...jobOperations],
      ["notifications.preferences", "events.read", "search.index", "search.query", "links.read", "references.resolve"]
    )
  })

  it("names the capability each aliased operation needs", () => {
    assert.deepStrictEqual(
      [
        "storage.objects.list",
        "storage.objects.handoff",
        "storage.objects.adopt",
        "notifications.preferences",
        "events.read",
        "search.index"
      ].map(requiredCapability),
      [
        "storage.objects.read",
        "storage.objects.share",
        "storage.objects.write",
        "notifications.send",
        "events.subscribe",
        "search.index"
      ]
    )
  })
})
