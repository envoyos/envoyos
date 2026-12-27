/**
 * Owner approval of write tools that an MCP client asks an installed app to run.
 */
import { assert, layer } from "@effect/vitest"
import { clients } from "@envoyos/mcp/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Approvals from "@envoyos/workflows/Approvals"
import { inspect, inspectIn, submit, ToolProof } from "@envoyos/workflows/Installed"
import { approvals } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { documentRequest, installedWorker, seedNotes } from "../fixtures/InstalledWorker.ts"
import { inRuntime, Postgres } from "../setup/Postgres.ts"

// A Notes installation and an MCP client allowed to call its `create` write tool.
const toolClient = Effect.gen(function*() {
  const seeded = yield* seedNotes()
  const worker = yield* installedWorker(seeded.installation, seeded.token)
  const app = seeded.installation.id
  const account = seeded.actor.id
  // MCP names a tool after the app's slug.
  const proof = ToolProof.make({
    client: randomUUID(),
    tool: seeded.installation.slug + ".create",
    operation: { name: "create", version: 1 },
    write: true,
    changes: "ask"
  })

  yield* seeded.db.insert(clients).values({
    id: proof.client,
    owner: account,
    name: "editor",
    clientId: "envoyos-desktop",
    redirect: "http://127.0.0.1:9999/callback",
    ongoing: false,
    challenge: randomUUID(),
    discovery: "direct",
    digest: randomUUID(),
    audience: "local",
    scopes: [{ app, native: "write", tools: [proof.tool], resources: false, prompts: false, revision: 1 }],
    created: 0,
    window: 0,
    expires: (yield* Clock.currentTimeMillis) + 9999999
  })

  const request = Effect.gen(function*() {
    const run = yield* submit(app, account, { ...documentRequest(), job: "document.tool" }, proof)
    assert.strictEqual(run.status, "waiting_approval")

    return run
  })
  const approve = Effect.gen(function*() {
    const run = yield* request
    const approval = (yield* Approvals.list(account)).find((item) => item.run === run.id)!
    yield* Approvals.decide(approval.id, account, approval.digest, "approve")

    return run
  })

  return { ...seeded, ...worker, app, account, proof, request, approve }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed tools", (it) => {
  it.effect("holds a write tool run until the owner approves it", () =>
    inRuntime(Effect.gen(function*() {
      const { claim, request } = yield* toolClient

      yield* request

      assert.isNull(yield* claim)
    })))

  it.effect("gives the owner an hour to decide and the job its full timeout from its start", () =>
    inRuntime(Effect.gen(function*() {
      const { account, claim, poll, request } = yield* toolClient
      const run = yield* request

      yield* TestClock.adjust("59 minutes")
      const approval = (yield* Approvals.list(account)).find((item) => item.run === run.id)!
      yield* Approvals.decide(approval.id, account, approval.digest, "approve")

      yield* TestClock.adjust("59 minutes")
      const now = yield* Clock.currentTimeMillis
      assert.containsSubset(yield* claim, { id: run.id, generation: 2, deadline: now + 3600000 })

      for (let step = 0; step < 4; step++) {
        yield* TestClock.adjust("30 seconds")
        assert.strictEqual(yield* poll({ _tag: "Renew", id: run.id, generation: 2 }), true)
      }
    })))

  it.effect("lets the worker complete while an owner inspection is open", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, claim, poll, approve } = yield* toolClient
      const run = yield* approve
      assert.containsSubset(yield* claim, { id: run.id })

      // An open inspection holds no row lock, so the worker's completion commits while it waits.
      const inspected = yield* Deferred.make<void>()
      const released = yield* Deferred.make<void>()
      const inspection = yield* db.transaction((tx) =>
        inspectIn(tx, app, account, run.id).pipe(
          Effect.andThen(Deferred.succeed(inspected, undefined)),
          Effect.andThen(Deferred.await(released))
        )
      ).pipe(Effect.forkChild)
      yield* Deferred.await(inspected)

      assert.strictEqual(yield* poll({ _tag: "Complete", id: run.id, generation: 2, output: { id: run.id } }), true)

      yield* Deferred.succeed(released, undefined)
      yield* Fiber.join(inspection)
      assert.containsSubset(yield* inspect(app, account, run.id), { status: "completed", output: { id: run.id } })
    })))

  it.effect("denies an approved run when a newer undecided request supersedes the approval", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, claim, approve } = yield* toolClient
      const run = yield* approve

      yield* db.insert(approvals).values({
        run: run.id,
        generation: 2,
        digest: randomUUID(),
        approver: account,
        expires: (yield* Clock.currentTimeMillis) + 900000
      })

      assert.isNull(yield* claim)
      assert.containsSubset(yield* inspect(app, account, run.id), { status: "failed", failure: "Denied" })
    })))

  it.effect("hands the worker the tool proof and denies completion once the client is revoked", () =>
    inRuntime(Effect.gen(function*() {
      const { db, account, claim, poll, proof, approve } = yield* toolClient
      const run = yield* approve
      assert.containsSubset(yield* claim, {
        id: run.id,
        generation: 2,
        owner: account,
        tool: { client: proof.client, tool: proof.tool, write: true }
      })

      yield* db.update(clients).set({ revoked: true }).where(eq(clients.id, proof.client))

      yield* poll({ _tag: "Complete", id: run.id, generation: 2, output: { id: run.id } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
    })))
})
