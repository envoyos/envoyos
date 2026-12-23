import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { outbox } from "@envoyos/events/Schema"
import { vault } from "@envoyos/identity/Schema"
import { disconnect as disconnectConnection } from "@envoyos/integrations/connections/Disconnect"
import * as Sync from "@envoyos/integrations/Sync"
import { pruneToolRuns } from "@envoyos/workflows/Retention"
import { toolFlows } from "@envoyos/workflows/Schema"
import * as Flows from "@envoyos/workflows/ToolFlows"
import { tick as advanceFlows } from "@envoyos/workflows/ToolRunner"
import { eq, sql } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { invocation, type Receiver, withProviders } from "../fixtures/ConnectedAccounts.ts"
import { ownerCall } from "../fixtures/GoogleCalendar.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { Postgres } from "../setup/Postgres.ts"

// Saves a background flow that replays the owner's call twice whenever alpha publishes `sync.updated`.
const eventFlow = Effect.fnUntraced(function*(receiver: Receiver) {
  const { owner } = receiver
  const context = yield* ownerCall(receiver)

  // An event flow starts a run for each matching app event of any owner, so earlier cases' syncs leave none behind.
  yield* (yield* Database).delete(outbox).where(eq(outbox.name, "sync.updated"))

  const flow = yield* Flows.save(owner, {
    name: "Calendar",
    id: randomUUID(),
    receipts: [context.source, context.source],
    background: true,
    onFailure: "pause",
    trigger: { kind: "event", app: "alpha", event: "sync.updated" }
  })
  const current = Flows.list(owner).pipe(Effect.map((rows) => rows.find((row) => row.id === flow.id)!))

  return { ...context, flow, current, advance: advanceFlows(owner.apps) }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Tool flows", (it) => {
  it.effect("starts one event-triggered flow run when two passes race", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { first, current, advance } = yield* eventFlow(receiver)
        yield* TestClock.adjust("1 second")
        const sync = yield* Sync.create(owner, "alpha", { ...invocation(first), interval: 60000 })
        yield* Sync.tick(owner.apps)
        yield* Sync.tick(owner.apps)
        yield* Sync.change(owner, sync.id, "pause")

        yield* Effect.all([advance, advance], { concurrency: 2 })

        // The pass that loses the race retries its step later, so give the run a few passes to settle.
        yield* advance.pipe(
          Effect.andThen(current),
          Effect.repeat({ until: ({ runs }) => runs[0]?.status === "completed", times: 5 })
        )

        const { runs } = yield* current
        assert.lengthOf(runs, 1)
        assert.strictEqual(runs[0].status, "completed")
        assert.lengthOf(runs[0].receipts, 2)
      })
    ))

  it.effect("does not replay an event once retention prunes the run it started", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { first, current, advance } = yield* eventFlow(receiver)
        yield* TestClock.adjust("1 second")
        const sync = yield* Sync.create(owner, "alpha", { ...invocation(first), interval: 60000 })
        yield* Sync.tick(owner.apps)
        yield* Sync.tick(owner.apps)
        yield* Sync.change(owner, sync.id, "pause")

        yield* advance
        yield* advance
        yield* advance
        assert.strictEqual((yield* current).runs[0]?.status, "completed")

        // Events take their time from the database clock, which the test clock cannot move. The runtime cannot
        // update the append-only outbox, so the migrator ages the event instead.
        yield* asMigrator(
          Effect.flatMap(Database, (db) =>
            db.update(outbox).set({ occurred: sql`${outbox.occurred} - 600000` }).where(
              eq(outbox.name, "sync.updated")
            ))
        )
        yield* advance
        yield* TestClock.adjust("1 minute")
        yield* pruneToolRuns(yield* Clock.currentTimeMillis, 500)
        yield* advance

        assert.isEmpty((yield* current).runs)
      })
    ))

  it.effect("starts one manual flow run per request key, even once the flow pauses", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { flow, current, advance } = yield* eventFlow(receiver)
        const manual = Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })

        yield* manual
        yield* manual
        yield* Flows.control(owner, { action: "pause", id: flow.id, key: randomUUID() })
        yield* advance

        assert.lengthOf((yield* current).runs, 1)
      })
    ))

  it.effect("fails a run whose step keeps failing on infrastructure", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { flow, current, advance } = yield* eventFlow(receiver)
        const db = yield* Database
        const [saved] = yield* db.select({ credential: toolFlows.credential }).from(toolFlows)
          .where(eq(toolFlows.id, flow.id))
        // A sealed input that no longer opens fails before any integration sees the step.
        yield* db.update(vault).set({ ciphertext: "unreadable" }).where(eq(vault.id, saved.credential))
        yield* Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })

        for (let pass = 0; pass < 4; pass++) yield* advance
        assert.strictEqual((yield* current).runs[0]?.status, "ready")

        yield* advance
        assert.strictEqual((yield* current).runs[0]?.status, "failed")
      })
    ))

  it.effect("runs an interval flow only once its interval has passed", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { source } = yield* ownerCall(receiver)
        const advance = advanceFlows(owner.apps)
        const schedule = yield* Flows.save(owner, {
          name: "Scheduled calendar",
          id: randomUUID(),
          receipts: [source],
          background: true,
          onFailure: "pause",
          trigger: { kind: "interval", everyMs: 60000 }
        })
        const scheduled = Flows.list(owner).pipe(Effect.map((rows) => rows.find((row) => row.id === schedule.id)!))

        yield* advance
        assert.isEmpty((yield* scheduled).runs)

        yield* TestClock.adjust("3 minutes")
        yield* advance
        yield* advance

        const after = yield* scheduled
        assert.lengthOf(after.runs, 1)
        assert.strictEqual(after.runs[0].status, "completed")
        assert.strictEqual(after.nextAt, (yield* Clock.currentTimeMillis) + 60000)
      })
    ))

  it.effect("pauses a flow whose run fails because its account disconnected", () =>
    withProviders((receiver) =>
      Effect.gen(function*() {
        const { owner } = receiver
        const { work, flow, current, advance } = yield* eventFlow(receiver)
        yield* Flows.control(owner, { action: "run", key: randomUUID(), id: flow.id })
        yield* Flows.control(owner, { action: "pause", id: flow.id, key: randomUUID() })
        yield* disconnectConnection(owner, work.id)

        yield* Flows.control(owner, { action: "enable", id: flow.id, key: randomUUID() })
        yield* advance

        assert.isFalse((yield* current).enabled)
        assert.isTrue((yield* current).runs.some((run) => run.status === "failed" && run.reason === "Denied"))
      })
    ))
})
