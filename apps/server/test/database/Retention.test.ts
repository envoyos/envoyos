import { assert, layer } from "@effect/vitest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { retentionRuns } from "@envoyos/database/schema/Retention"
import { publish } from "@envoyos/events/Outbox"
import { pruneEvents } from "@envoyos/events/Retention"
import { deliveries, executions, outbox, receipts, rules } from "@envoyos/events/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { defaultRetention, type RetentionPolicy } from "@envoyos/protocol/Retention"
import { Missing } from "@envoyos/sdk/Errors"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { readUncached, write } from "@envoyos/settings/Settings"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { sweep } from "../../src/modules/retention/Retention.ts"
import { type Target, targets } from "../../src/modules/retention/Targets.ts"
import { Postgres } from "../setup/Postgres.ts"

const actor = randomUUID()
const ownerCall = (tx: Transaction, now: number) => ({
  tx,
  actor: { id: actor, kind: "owner" as const, fresh: true },
  apps: [],
  now,
  traceId: randomUUID(),
  origin: "local"
})

const start = Effect.gen(function*() {
  const db = yield* Database
  yield* db.insert(owner).values({ id: actor }).onConflictDoNothing()
})

const setPolicy = Effect.fnUntraced(function*(change: Partial<RetentionPolicy>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const call = ownerCall(tx, now)
      const current = yield* readUncached(call, "system", "", "retention")

      yield* write(call, "system", "", "retention", {
        scope: "owner",
        revision: current.revision,
        value: { ...defaultRetention, ...change }
      })
    })
  )
})

// An event whose deliveries all completed when it was published.
const completedEvent = Effect.gen(function*() {
  const db = yield* Database
  const id = yield* db.transaction((tx) => publish(tx, { app: "alpha", name: "settings.updated", id: "timezone" }))
  const [event] = yield* db.select({ occurred: outbox.occurred }).from(outbox).where(eq(outbox.id, id))

  yield* db.update(deliveries).set({ state: "completed", due: event.occurred }).where(eq(deliveries.event, id))
  yield* db.insert(receipts).values({ event: id, subscriber: "live", completed: event.occurred })

  return id
})

const automation = Effect.fnUntraced(function*(event: string, state: "running" | "completed") {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis
  const source = Schema.decodeUnknownSync(InstallationId)(randomUUID())
  const [rule] = yield* db.insert(rules).values({
    owner: actor,
    source,
    topic: "settings.updated",
    version: 1,
    revision: 1,
    definition: { name: "Retention", source, topic: "settings.updated", version: 1, daily: 1, maxCost: 0, steps: [] },
    pins: {},
    created: now
  }).returning()
  const [run] = yield* db.insert(executions).values({
    rule: rule.id,
    event,
    revision: 1,
    state,
    created: now,
    due: now
  })
    .returning()

  return run.id
})

const exists = Effect.fnUntraced(function*(event: string) {
  const db = yield* Database
  return (yield* db.select({ id: outbox.id }).from(outbox).where(eq(outbox.id, event))).length > 0
})

// Each case starts the test clock at the wall clock, as publish stamps events with the database's clock. It moves
// before the runtime layer starts, so the pool's own timers never jump.
layer(Postgres.layer, { timeout: "120 seconds" })("Retention", (it) => {
  it.effect("prunes completed events older than the activity window", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.now())
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const id = yield* completedEvent

        yield* TestClock.adjust("29 days")
        yield* sweep(targets)
        assert.isTrue(yield* exists(id))

        yield* TestClock.adjust("2 days")
        const outcomes = yield* sweep(targets)

        assert.isFalse(yield* exists(id))
        assert.isEmpty(yield* db.select().from(deliveries).where(eq(deliveries.event, id)))
        assert.isEmpty(yield* db.select().from(receipts).where(eq(receipts.event, id)))
        assert.deepInclude(outcomes, { target: "events.outbox", deleted: 1, complete: true, failure: null })
        assert.deepInclude(yield* db.select().from(retentionRuns).where(eq(retentionRuns.target, "events.outbox")), {
          target: "events.outbox",
          ranAt: yield* Clock.currentTimeMillis,
          deleted: 1,
          complete: true,
          failure: null
        })
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps events with an unfinished delivery or a running automation", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.now())
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const pending = yield* completedEvent
        yield* db.update(deliveries).set({ state: "pending" }).where(eq(deliveries.event, pending))
        const automated = yield* completedEvent
        const run = yield* automation(automated, "running")

        yield* TestClock.adjust("91 days")
        yield* sweep(targets)

        assert.isTrue(yield* exists(pending))
        assert.isTrue(yield* exists(automated))

        // A finished run follows the runs window, and its event goes on the pass after it.
        yield* db.update(executions).set({ state: "completed" }).where(eq(executions.id, run))
        yield* sweep(targets)
        yield* sweep(targets)

        assert.isEmpty(yield* db.select().from(executions).where(eq(executions.id, run)))
        assert.isFalse(yield* exists(automated))
        assert.isTrue(yield* exists(pending))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps a failing target from stopping the others", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.now())
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const id = yield* completedEvent
        const registry: ReadonlyArray<Target> = [
          { name: "failing", category: "activity", prune: () => Effect.fail(new Missing()) },
          { name: "events.outbox", category: "activity", prune: pruneEvents }
        ]

        yield* TestClock.adjust("31 days")
        const outcomes = yield* sweep(registry)

        assert.deepStrictEqual(outcomes, [
          { target: "failing", deleted: 0, complete: false, failure: "Missing" },
          { target: "events.outbox", deleted: 1, complete: true, failure: null }
        ])
        assert.isFalse(yield* exists(id))
        const [failing] = yield* db.select().from(retentionRuns).where(eq(retentionRuns.target, "failing"))
        assert.deepInclude(failing, { complete: false, failure: "Missing" })
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("reads the owner's window", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.now())
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const id = yield* completedEvent
        yield* setPolicy({ activity: 7 })

        yield* TestClock.adjust("8 days")
        yield* sweep(targets, { dryRun: true })
        assert.isTrue(yield* exists(id))

        const outcomes = yield* sweep(targets)

        assert.isFalse(yield* exists(id))
        assert.deepInclude(outcomes, { target: "events.outbox", deleted: 1, complete: true, failure: null })
        yield* setPolicy({})
      }).pipe(Effect.provide(runtime))
    }))
})
