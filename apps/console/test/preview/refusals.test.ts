/**
 * Preview writes accept and refuse what the server does. Each row names an action, the state it starts from and
 * production's outcome, so a change to a Core state machine that preview does not follow fails here.
 */
import { assert, describe, it } from "@effect/vitest"
import { defaultRetention } from "@envoyos/protocol/Retention"
import { GuestId } from "@envoyos/sdk/Identifiers"
import { Result } from "effect"

import { changeAccess, claimInvitation, inviteGuest } from "../../src/preview/actions/access.ts"
import { removeMcpClient, revokeAgent } from "../../src/preview/actions/agents.ts"
import { changeRetention, restorePoint, resumeCredentials } from "../../src/preview/actions/data.ts"
import {
  approveRun,
  cancelRun,
  changeRule,
  rejectRun,
  retryRun,
  setRunStatus,
  signalRun
} from "../../src/preview/actions/execution.ts"
import { decideTool, loseTool } from "../../src/preview/actions/tools.ts"
import { redeliver } from "../../src/preview/actions/webhooks.ts"
import { castOf } from "../../src/preview/cast.ts"
import { previewId } from "../../src/preview/ids.ts"
import type { World } from "../../src/preview/world/World.ts"
import { makeWorld } from "../../src/preview/world/World.ts"

const now = Date.UTC(2026, 11, 22, 9)
const world = makeWorld(castOf("household"), now)

type Applied = Result.Result<{ readonly world: World }, { readonly _tag: string }>

const refusal = (result: Applied) => Result.isFailure(result) ? result.failure._tag : "applied"

const worldOf = (result: Applied) => Result.getOrThrow(result).world

// Household runs 0 to 6 are running, failed, completed, waiting for approval, reconciling, queued and waiting for
// capacity. Run 4 is journaled.
const run = (index: number) => previewId("run", index)

const statusOf = (current: World, id: string) => current.execution.runs.find((each) => each.id === id)?.status

const inState = (status: Parameters<typeof setRunStatus.apply>[2]) => worldOf(setRunStatus.apply(world, run(0), status))

// The tags each screen handles: Retention reloads on Conflict, Approvals and Backups show it, Runs shows Missing.
it("retention saves at the current revision and refuses a stale one", () => {
  const { revision } = world.data.retention

  assert.strictEqual(refusal(changeRetention.apply(world, revision, defaultRetention)), "applied")
  assert.strictEqual(refusal(changeRetention.apply(world, revision - 1, defaultRetention)), "Conflict")
})

it("a resume refuses a count that changed since the review, and nothing suspended", () => {
  const restored = worldOf(restorePoint.apply(world))

  assert.strictEqual(refusal(resumeCredentials.apply(restored, "agent", 2)), "applied")
  assert.strictEqual(refusal(resumeCredentials.apply(restored, "agent", 1)), "Conflict")
  assert.strictEqual(refusal(resumeCredentials.apply(world, "agent", 2)), "Missing")
})

describe("runs, as core/workflows Runs", () => {
  it("cancel leaves a finished run alone, asks a running one to stop and refuses a reconciling one", () => {
    assert.strictEqual(statusOf(worldOf(cancelRun.apply(world, run(2))), run(2)), "completed")
    assert.strictEqual(statusOf(worldOf(cancelRun.apply(world, run(0))), run(0)), "cancelling")
    assert.strictEqual(statusOf(worldOf(cancelRun.apply(world, run(5))), run(5)), "cancelled")
    assert.strictEqual(refusal(cancelRun.apply(world, run(4))), "Conflict")
    assert.strictEqual(refusal(cancelRun.apply(world, run(999_999))), "Missing")
  })

  it("retry makes one run per key from a stopped run and refuses a completed or journaled one", () => {
    const once = worldOf(retryRun.apply(world, run(1), "key-1"))
    const twice = worldOf(retryRun.apply(once, run(1), "key-1"))

    assert.strictEqual(twice.execution.runs.length, world.execution.runs.length + 1)
    assert.strictEqual(
      worldOf(retryRun.apply(once, run(1), "key-2")).execution.runs.length,
      once.execution.runs.length + 1
    )
    assert.strictEqual(refusal(retryRun.apply(world, run(2), "key-1")), "Conflict")
    assert.strictEqual(
      refusal(retryRun.apply(worldOf(setRunStatus.apply(world, run(4), "failed")), run(4), "key-1")),
      "Conflict"
    )
    assert.strictEqual(refusal(retryRun.apply(world, run(999_999), "key-1")), "Missing")
  })

  it("a signal continues a waiting run and settles a reconciling one", () => {
    const waiting = inState("waiting_signal")
    const reconciling = inState("reconciling")

    assert.strictEqual(statusOf(worldOf(signalRun.apply(waiting, run(0), 1, "continue")), run(0)), "queued")
    assert.strictEqual(refusal(signalRun.apply(waiting, run(0), 1, "confirmed")), "Conflict")
    assert.strictEqual(refusal(signalRun.apply(reconciling, run(0), 1, "continue")), "Conflict")
    assert.strictEqual(refusal(signalRun.apply(reconciling, run(0), 2, "confirmed")), "Conflict")
    assert.strictEqual(statusOf(worldOf(signalRun.apply(reconciling, run(0), 1, "confirmed")), run(0)), "completed")

    const absent = worldOf(signalRun.apply(reconciling, run(0), 1, "absent"))
    const late = { ...reconciling, now: now + 2 * 60 * 60_000 }

    assert.strictEqual(statusOf(absent, run(0)), "queued")
    assert.strictEqual(absent.execution.runs.find((each) => each.id === run(0))?.generation, 2)
    assert.strictEqual(statusOf(worldOf(signalRun.apply(late, run(0), 1, "absent")), run(0)), "timed_out")
  })
})

describe("approvals, as core/workflows Approvals.decide", () => {
  const pending = world.execution.approvals.find((each) => each.decision === null)!

  it("applies a decision once, and accepts the same one again", () => {
    const approved = worldOf(approveRun.apply(world, pending.id, pending.digest))

    assert.strictEqual(statusOf(approved, pending.run), "queued")
    assert.strictEqual(refusal(approveRun.apply(approved, pending.id, pending.digest)), "applied")
    assert.strictEqual(refusal(rejectRun.apply(approved, pending.id, pending.digest)), "Conflict")
  })

  it("refuses a digest the owner did not review, an expired request and an unknown one", () => {
    assert.strictEqual(refusal(approveRun.apply(world, pending.id, "sha256:stale")), "Forbidden")
    assert.strictEqual(
      refusal(approveRun.apply({ ...world, now: pending.expires }, pending.id, pending.digest)),
      "Conflict"
    )
    assert.strictEqual(refusal(approveRun.apply(world, previewId("approval", 999_999), pending.digest)), "Missing")
  })

  it("a rejection cancels the run", () => {
    assert.strictEqual(statusOf(worldOf(rejectRun.apply(world, pending.id, pending.digest)), pending.run), "cancelled")
  })
})

describe("tool requests, as core/integrations executions/Approvals.decide", () => {
  const [completed, , pendingWrite] = world.connections.executions
  const digest = pendingWrite!.digest
  const lost = worldOf(loseTool.apply(world, completed!.id))
  const stateOf = (current: World, id: string) => current.connections.executions.find((each) => each.id === id)?.state

  it("approves or rejects only a pending request, and only within 15 minutes", () => {
    assert.strictEqual(
      stateOf(worldOf(decideTool.apply(world, pendingWrite!.id, digest, "approve")), pendingWrite!.id),
      "approved"
    )
    assert.strictEqual(
      stateOf(worldOf(decideTool.apply(world, pendingWrite!.id, digest, "reject")), pendingWrite!.id),
      "rejected"
    )
    assert.strictEqual(refusal(decideTool.apply(lost, completed!.id, digest, "approve")), "Conflict")
    assert.strictEqual(
      refusal(decideTool.apply({ ...world, now: now + 15 * 60_000 }, pendingWrite!.id, digest, "approve")),
      "Conflict"
    )
  })

  it("settles only an unknown outcome, and sends an absent write again", () => {
    assert.strictEqual(
      stateOf(worldOf(decideTool.apply(lost, completed!.id, digest, "confirmed")), completed!.id),
      "completed"
    )
    assert.strictEqual(
      stateOf(worldOf(decideTool.apply(lost, completed!.id, digest, "absent")), completed!.id),
      "approved"
    )
    assert.strictEqual(refusal(decideTool.apply(world, pendingWrite!.id, digest, "confirmed")), "Conflict")
  })

  it("refuses a digest the owner did not review and an unknown request", () => {
    assert.strictEqual(refusal(decideTool.apply(world, pendingWrite!.id, "sha256:stale", "approve")), "Forbidden")
    assert.strictEqual(
      refusal(decideTool.apply(world, previewId("execution", 999_999), digest, "approve")),
      "Forbidden"
    )
  })
})

describe("automation rules, as the server's events Rules.change", () => {
  const rule = previewId("rule", 0)
  const waiting = previewId("automationRun", 0)
  const inventory = (current: World) => current.execution.automations
  const paused = worldOf(changeRule.apply(world, { _tag: "pause", id: rule, paused: true, revision: 1 }))
  const drive = world.cast.platform.apps.find((app) => app.slug === "drive")!
  const created = world.execution.events.find((each) =>
    each.app === drive.id && each.name === "storage.object.created" && each.version === 1
  )!

  it("a pause keeps the revision, so a save after it at the same revision applies", () => {
    assert.strictEqual(inventory(paused).definitions[0]!.revision, 1)

    const definition = inventory(world).definitions[0]!.definition
    const saved = worldOf(changeRule.apply(paused, { _tag: "save", id: rule, revision: 1, definition }))

    assert.strictEqual(inventory(saved).definitions[0]!.paused, true)
    assert.strictEqual(
      refusal(changeRule.apply(world, { _tag: "save", id: previewId("rule", 99), revision: 1, definition })),
      "Conflict"
    )
    assert.strictEqual(
      refusal(changeRule.apply(world, { _tag: "pause", id: previewId("rule", 99), paused: true, revision: 1 })),
      "Conflict"
    )
  })

  it("a decision needs a run waiting at that approval step, and moves it on", () => {
    const decided = worldOf(changeRule.apply(world, { _tag: "decide", id: waiting, approve: true, step: 1 }))
    const after = inventory(decided).recent[0]!

    assert.deepStrictEqual([after.state, after.step, after.history.at(-1)?.outcome], ["queued", 2, "approved"])
    assert.strictEqual(
      refusal(changeRule.apply(world, { _tag: "decide", id: waiting, approve: true, step: 0 })),
      "Conflict"
    )
    assert.strictEqual(
      refusal(changeRule.apply(decided, { _tag: "decide", id: waiting, approve: true, step: 2 })),
      "Conflict"
    )
    assert.strictEqual(
      refusal(changeRule.apply(paused, { _tag: "decide", id: waiting, approve: true, step: 1 })),
      "Missing"
    )
  })

  it("a replay needs a failed run", () => {
    assert.strictEqual(refusal(changeRule.apply(world, { _tag: "replay", id: waiting })), "Conflict")
  })

  it("a start needs an unpaused rule and its source's event, once per event", () => {
    const started = worldOf(changeRule.apply(world, { _tag: "start", id: rule, event: created.id }))

    assert.strictEqual(inventory(started).recent.length, inventory(world).recent.length + 1)
    assert.strictEqual(refusal(changeRule.apply(started, { _tag: "start", id: rule, event: created.id })), "Conflict")
    assert.strictEqual(refusal(changeRule.apply(paused, { _tag: "start", id: rule, event: created.id })), "Missing")
    assert.strictEqual(
      refusal(changeRule.apply(world, { _tag: "start", id: rule, event: previewId("event", 0) })),
      "Missing"
    )
  })
})

describe("access, as the server's dashboard changeAccess", () => {
  const device = world.access.devices.find((each) => !each.revoked)!
  const share = world.access.shares.find((each) => each.revoked === null)!
  const guest = world.access.guests.find((each) => !each.revoked)!

  it("routes by the action: a device revoke repeats, a revoked share is gone and a guest is no device", () => {
    const revoked = worldOf(changeAccess.apply(world, device.id, { action: "revoke" }))
    const unpublished = worldOf(changeAccess.apply(world, share.id, { action: "unpublish" }))

    assert.strictEqual(refusal(changeAccess.apply(revoked, device.id, { action: "revoke" })), "applied")
    assert.strictEqual(refusal(changeAccess.apply(unpublished, share.id, { action: "unpublish" })), "Missing")
    assert.strictEqual(refusal(changeAccess.apply(world, guest.id, { action: "revoke" })), "Missing")
    assert.strictEqual(refusal(changeAccess.apply(world, share.id, { action: "revoke" })), "Missing")
  })

  it("disables only the guest who claimed the invitation", () => {
    const other = GuestId.make(previewId("guest", 999_999))

    assert.strictEqual(refusal(changeAccess.apply(world, guest.id, { action: "disable", guestId: other })), "Conflict")
  })

  it("gives each claimed invitation its own guest", () => {
    const first = worldOf(inviteGuest.apply(world, "Avery"))
    const a = first.access.guests[0]!.id
    const second = worldOf(inviteGuest.apply(worldOf(claimInvitation.apply(first, a)), "Blake"))
    const b = second.access.guests[0]!.id
    const claimedBoth = worldOf(claimInvitation.apply(second, b))
    const ids = [a, b].map((id) => claimedBoth.access.guests.find((each) => each.id === id)?.guest)

    assert.notStrictEqual(ids[0], ids[1])
  })
})

describe("webhooks, agents and MCP clients, as core/integrations, core/agents and core/mcp", () => {
  const outgoing = world.connections.histories.flatMap((history) => history.outgoing)
  const failed = outgoing.find((each) => each.state === "failed")!
  const delivered = outgoing.find((each) => each.state === "delivered")!
  const agent = world.intelligence.agents.list.find((each) => each.definition)!
  const client = world.intelligence.mcp.clients.find((each) => !each.revoked)!

  it("a retry needs a failed delivery and leaves it pending for the worker", () => {
    const retried = worldOf(redeliver.apply(world, failed.id, "retry"))
    const state = retried.connections.histories.flatMap((history) => history.outgoing)
      .find((each) => each.id === failed.id)?.state

    assert.strictEqual(state, "pending")
    assert.strictEqual(refusal(redeliver.apply(world, delivered.id, "retry")), "Conflict")
    assert.strictEqual(refusal(redeliver.apply(world, failed.id, "confirmed")), "Conflict")
  })

  it("an agent revoke keeps the revision and refuses a second one", () => {
    const revoked = worldOf(revokeAgent.apply(world, agent.id, agent.revision))

    assert.strictEqual(revoked.intelligence.agents.list.find((each) => each.id === agent.id)?.revision, agent.revision)
    assert.strictEqual(refusal(revokeAgent.apply(revoked, agent.id, agent.revision)), "Conflict")
  })

  it("removing an MCP client again succeeds and keeps its grants", () => {
    const removed = worldOf(removeMcpClient.apply(world, client.id))

    assert.strictEqual(refusal(removeMcpClient.apply(removed, client.id)), "applied")
    assert.strictEqual(removed.intelligence.mcp.grants.length, world.intelligence.mcp.grants.length)
  })
})
