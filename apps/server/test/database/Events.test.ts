import { PgClient } from "@effect/sql-pg/PgClient"
import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import * as Scheduler from "@envoyos/database/Scheduler"
import { Wakeups } from "@envoyos/database/Wakeups"
import { observeApplications } from "@envoyos/events/Applications"
import { acknowledge, type Consumer, deliver, record, reserve } from "@envoyos/events/Dispatch"
import { decisions, deliveryHistory, history, inspect, list, page } from "@envoyos/events/History"
import { publish } from "@envoyos/events/Outbox"
import { configure, recover } from "@envoyos/events/Replay"
import { pruneEvents } from "@envoyos/events/Retention"
import { deliveries, outbox, subscribers } from "@envoyos/events/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { documents } from "@envoyos/search/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { submit } from "@envoyos/workflows/Runs"
import { reports } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Cause, Clock, Deferred, Duration, Effect, Fiber, Layer, Logger, Queue } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { consumers } from "../../src/modules/events/Dispatch.ts"
import { eventually } from "../fixtures/Eventually.ts"
import { asMigrator } from "../fixtures/Migrator.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const app = "alpha"
const actor = OwnerId.make(randomUUID())
const registered = consumers([app], { publish: () => Effect.void })

// One scheduler pass of every subscriber task.
const dispatch = (subscribers: ReadonlyMap<string, Consumer>) =>
  Effect.forEach(subscribers, ([subscriber, consume]) => deliver(subscriber, consume), { discard: true })

// Subscribers reserve the oldest due deliveries of every event, so each case starts with none left by another.
const undelivered = asMigrator(Effect.flatMap(Database, (db) => db.delete(deliveries)))

layer(Postgres.layer, { timeout: "90 seconds" })("Application events", (it) => {
  it.effect("rolls back a report with its deliveries and recovers a committed projection after lease loss", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 1))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        yield* db.insert(owner).values({ id: actor })
        const resource = randomUUID()
        const run = yield* submit({
          app,
          owner: actor,
          job: "report.generate",
          key: randomUUID(),
          input: { resourceId: resource }
        })
        const values = { run: run.id, resource, published: 1 }
        const name = "workflow.report.published"
        const hints = yield* (yield* PgClient).listen("envoyos_work")
        const abort = new TestFailure({ reason: "abort" })
        const failure = yield* db.transaction((tx) => Effect.gen(function*() {
          yield* tx.insert(reports).values(values)
          assert.lengthOf(yield* tx.select().from(outbox).where(eq(outbox.name, name)), 1)
          return yield* abort
        })).pipe(Effect.flip)
        assert.strictEqual(failure, abort)
        assert.isEmpty(yield* list({ name }))
        assert.isEmpty(yield* db.select().from(reports))
        assert.strictEqual(yield* Queue.size(hints), 0)
        yield* db.insert(reports).values(values)
        const woken = [(yield* Queue.take(hints)).payload, (yield* Queue.take(hints)).payload]
        assert.deepEqual(woken.sort(), ["events:live", "events:search"])
        const [fact] = yield* list({ name })
        assert.lengthOf(yield* deliveryHistory(fact.id), 2)
        const claims = (yield* Effect.all([reserve("search"), reserve("search")], { concurrency: 2 })).flat()
        assert.lengthOf(claims, 1)
        const [lost] = claims
        const project = registered.get("search")
        assert.isDefined(project)
        if (!project) return
        yield* project(lost, "search:" + fact.id)
        assert.lengthOf(yield* db.select().from(documents).where(eq(documents.id, run.id)), 1)
        yield* TestClock.adjust("31 seconds")
        const [replacement] = yield* reserve("search")
        assert.isFalse(yield* acknowledge(lost, "completed"))
        yield* record(replacement, () => Effect.die("repeated committed write"))
        assert.isTrue(yield* acknowledge(replacement, "completed"))
        assert.deepEqual((yield* history(fact.id)).map((row) => row.outcome), ["completed", "expired"])
        yield* db.update(reports).set({ compensated: 2 }).where(eq(reports.run, run.id))
        yield* dispatch(registered)
        const request = { action: "rebuild", preview: false, reason: "Refresh the projection" } as const
        assert.deepEqual(yield* recover(fact.id, actor, request), ["search.rebuild"])
        yield* dispatch(registered)
        const [document] = yield* db.select().from(documents).where(eq(documents.id, run.id))
        assert.isTrue(document.deleted)
      }).pipe(Effect.scoped, Effect.provide(runtime))
    }))

  it.effect("isolates failed deliveries, audits only the repair and keeps uncertain writes out of automatic replay", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 1))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const id = yield* db.transaction((tx) => publish(tx, { app, name: "settings.updated", id: "timezone" }))
        assert.strictEqual((yield* inspect(id)).resourceId, "timezone")
        const reason = "Repair the live subscriber"
        yield* configure("live", actor, { mode: "paused", reason })
        assert.isEmpty(yield* reserve("live"))
        // Resuming wakes the subscriber's task at once. A change that keeps the mode wakes nothing.
        assert.include(yield* wakes(configure("live", actor, { mode: "active", capacity: 4, reason })), "events:live")
        assert.notInclude(
          yield* wakes(db.update(subscribers).set({ retries: 0 }).where(eq(subscribers.id, "live"))),
          "events:live"
        )
        const attempts = yield* reserve("live")
        for (const claim of attempts) yield* acknowledge(claim, claim.event.id === id ? "retry" : "completed")
        assert.strictEqual((yield* deliveryHistory(id))[0].state, "failed")
        const request = { action: "retry", reason, preview: false } as const
        assert.deepEqual(yield* recover(id, actor, { ...request, preview: true }), ["live"])
        assert.isEmpty(yield* decisions(id))
        assert.deepEqual(yield* recover(id, actor, request), ["live"])
        assert.isEmpty(yield* recover(id, actor, request))
        assert.deepInclude((yield* decisions(id))[0], { actor, reason })
        const [claim] = yield* reserve("live")
        yield* acknowledge(claim, "unknown")
        // Events are append-only for the runtime, so the migrator ages this one.
        yield* asMigrator(
          Effect.flatMap(Database, (db) => db.update(outbox).set({ occurred: 1 }).where(eq(outbox.id, id)))
        )
        assert.isEmpty(yield* recover(id, actor, request))
        const before = (yield* Clock.currentTimeMillis) - 30 * 86400000
        yield* pruneEvents(before, 500)
        assert.lengthOf(yield* db.select().from(outbox).where(eq(outbox.id, id)), 1)
        yield* recover(id, actor, { ...request, action: "confirmed", subscriber: "live" })
        assert.strictEqual((yield* deliveryHistory(id))[0].state, "completed")
        const parent = yield* inspect(id)
        const child = yield* db.transaction((tx) =>
          publish(tx, { app, name: "settings.updated", id: "timezone", parent })
        )
        const envelope = yield* inspect(child)
        assert.strictEqual(envelope.causation, id)
        assert.strictEqual(envelope.correlation, parent.correlation)
        yield* asMigrator(
          Effect.flatMap(
            Database,
            (db) => db.update(outbox).set({ version: 999, payload: { private: "hidden" } }).where(eq(outbox.id, child))
          )
        )
        yield* dispatch(registered)
        assert.strictEqual((yield* deliveryHistory(child))[0].state, "quarantined")
        assert.deepEqual((yield* inspect(child)).payload, { id: "timezone" })
        yield* db.update(deliveries).set({ due: 1 }).where(eq(deliveries.event, id))
        yield* pruneEvents(before, 500)
        assert.isEmpty(yield* db.select().from(outbox).where(eq(outbox.id, id)))
        assert.isEmpty(yield* deliveryHistory(id))
        assert.isNotEmpty(yield* decisions(id))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("pages on past an event that retention deleted after it ended a page", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        const source = "history-" + randomUUID().slice(0, 8)
        yield* db.transaction((tx) =>
          Effect.forEach(
            Array.from({ length: 101 }, (_, index) => index),
            (index) => publish(tx, { app: source, name: "settings.updated", id: "item-" + index }),
            { discard: true }
          )
        )

        const first = yield* page({ app: source })
        assert.lengthOf(first.items, 100)
        yield* asMigrator(db.delete(outbox).where(eq(outbox.id, first.items[99]!.id)))

        const second = yield* page({ app: source, before: first.next! })
        assert.lengthOf(second.items, 1)
        assert.isNull(second.next)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("parks an expired claim without a new attempt while its subscriber drains", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 2))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const id = yield* db.transaction((tx) => publish(tx, { app, name: "storage.object.created", id: randomUUID() }))

        const claim = (yield* reserve("live")).find((item) => item.event.id === id)
        yield* TestClock.adjust("31 seconds")
        yield* configure("live", actor, { mode: "draining", reason: "Drain before maintenance" })
        assert.isEmpty(yield* reserve("live"))

        const live = (yield* deliveryHistory(id)).find((row) => row.subscriber === "live")
        assert.strictEqual(live?.state, "retry")
        const outcomes = (yield* history(id)).filter((row) => row.subscriber === "live")
        assert.deepEqual(outcomes.map((row) => [row.generation, row.outcome]), [[claim?.generation, "expired"]])

        yield* configure("live", actor, { mode: "active", capacity: 4, reason: "Resume after maintenance" })
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("completes a file event of an installed app, which indexes its own records", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 3))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const installed = randomUUID()
        const id = yield* db.transaction((tx) =>
          publish(tx, { app: installed, name: "storage.object.created", id: randomUUID() })
        )

        yield* dispatch(registered)

        const search = (yield* deliveryHistory(id)).find((row) => row.subscriber === "search")
        assert.strictEqual(search?.state, "completed")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("a defect in one claim retries only that claim", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 4))
      const { runtime } = yield* Postgres
      const entries: Array<Cause.Cause<unknown>> = []
      const capture = Logger.make<unknown, void>(({ message, cause }) => {
        if (String(message).includes("Event delivery failed")) entries.push(cause)
      })

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        yield* db.update(subscribers).set({ retries: 3 }).where(eq(subscribers.id, "live"))

        const failing = yield* db.transaction((tx) => publish(tx, { app, name: "settings.updated", id: "timezone" }))
        const passing = yield* db.transaction((tx) => publish(tx, { app, name: "settings.updated", id: "language" }))
        const live: Consumer = (claim) =>
          claim.event.id === failing ? Effect.die("consumer defect") : Effect.succeed("completed")

        yield* dispatch(new Map([["live", live]]))

        const state = (id: string) =>
          deliveryHistory(id).pipe(Effect.map((rows) => rows.find((row) => row.subscriber === "live")?.state))

        assert.strictEqual(yield* state(failing), "retry")
        assert.strictEqual(yield* state(passing), "completed")
        assert.lengthOf(entries, 1)
        assert.isTrue(Cause.hasDies(entries[0]))
      }).pipe(Effect.provide([runtime, Logger.layer([capture])]))
    }))

  it.effect("a slow subscriber does not delay another", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 5))
      const { runtime } = yield* Postgres
      const release = yield* Deferred.make<void>()

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const id = yield* db.transaction((tx) => publish(tx, { app, name: "storage.object.created", id: randomUUID() }))
        const slow: Consumer = () => Effect.as(Deferred.await(release), "completed")
        const fast: Consumer = () => Effect.succeed("completed")
        const tasks = [
          { name: "Events.search", run: deliver("search", slow) },
          { name: "Events.live", run: deliver("live", fast) }
        ]
        const settings = { ceiling: Duration.minutes(5), fallback: Duration.seconds(5), concurrency: 2 }
        const state = (subscriber: string) =>
          deliveryHistory(id).pipe(Effect.map((rows) => rows.find((row) => row.subscriber === subscriber)?.state))

        const scheduler = yield* Effect.forkChild(Scheduler.run(tasks, settings))
        yield* eventually(Effect.map(state("live"), (current) => current === "completed"))
        assert.strictEqual(yield* state("search"), "claimed")

        yield* Deferred.succeed(release, undefined)
        yield* eventually(Effect.map(state("search"), (current) => current === "completed"))
        yield* Fiber.interrupt(scheduler)
      }).pipe(Effect.scoped, Effect.provide([runtime, Wakeups.disabled]))
    }))

  it.effect("refills a free slot while another delivery of the same subscriber is slow", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 6))
      const { runtime } = yield* Postgres
      const release = yield* Deferred.make<void>()

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const created = () =>
          db.transaction((tx) => publish(tx, { app, name: "storage.object.created", id: randomUUID() }))
        const state = (id: string) =>
          deliveryHistory(id).pipe(Effect.map((rows) => rows.find((row) => row.subscriber === "search")?.state))

        yield* db.update(subscribers).set({ capacity: 2 }).where(eq(subscribers.id, "search"))
        const slow = yield* created()
        yield* TestClock.adjust("1 second")
        const rest = [yield* created(), yield* created()]
        const consume: Consumer = (claim) =>
          claim.event.id === slow ? Effect.as(Deferred.await(release), "completed") : Effect.succeed("completed")

        const pass = yield* Effect.forkChild(deliver("search", consume))
        yield* eventually(Effect.map(Effect.forEach(rest, state), (states) => states.every((s) => s === "completed")))
        assert.strictEqual(yield* state(slow), "claimed")

        yield* Deferred.succeed(release, undefined)
        assert.strictEqual((yield* Fiber.join(pass))._tag, "Worked")
        assert.strictEqual(yield* state(slow), "completed")
        yield* db.update(subscribers).set({ capacity: 4 }).where(eq(subscribers.id, "search"))
      }).pipe(Effect.scoped, Effect.provide(runtime))
    }))

  it.effect("publishes an application's run hints under the system tag too", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 1))
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        yield* db.insert(owner).values({ id: actor }).onConflictDoNothing()

        const hints: Array<{ readonly app: string; readonly resource: string; readonly id: string }> = []
        const live = consumers([app], {
          publish: (hint) =>
            Effect.sync(() => {
              hints.push(hint)
            })
        }).get("live")!
        const run = yield* submit({
          app,
          owner: actor,
          job: "report.generate",
          key: randomUUID(),
          input: { resourceId: randomUUID() }
        })

        yield* deliver("live", live)

        const published = hints.filter((hint) => hint.resource === "run" && hint.id === run.id)
        assert.deepStrictEqual(published.map((hint) => hint.app), [app, "system"])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("delivers a payload to prefix subscribers only", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const client = yield* PgClient
        const wakeups = yield* Wakeups
        const workers = yield* wakeups.subscribe("worker")
        const events = yield* wakeups.subscribe("events")
        yield* eventually(wakeups.listening)

        yield* client.notify("envoyos_work", "worker:abc")
        yield* client.notify("envoyos_work", "workers")

        assert.strictEqual(yield* Queue.take(workers), "worker:abc")
        yield* client.notify("envoyos_work", "events:search")
        assert.strictEqual(yield* Queue.take(events), "events:search")
        assert.strictEqual(yield* Queue.size(workers), 0)
      }).pipe(Effect.scoped, Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))

  it.effect("reports a reconnect", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        const client = yield* PgClient
        const wakeups = yield* Wakeups
        const connected = yield* wakeups.connected
        yield* eventually(wakeups.listening)
        yield* Queue.clear(connected)

        yield* client`select pg_terminate_backend(pid) from pg_stat_activity
          where usename = current_user and query like 'LISTEN %' and pid <> pg_backend_pid()`
        yield* eventually(Effect.map(wakeups.listening, (listening) => !listening))
        assert.strictEqual(yield* Queue.size(connected), 0)

        yield* TestClock.adjust("31 seconds")
        yield* Queue.take(connected)
        assert.isTrue(yield* wakeups.listening)
      }).pipe(Effect.scoped, Effect.provide(Wakeups.layer.pipe(Layer.provideMerge(runtime))))
    }))

  it.effect("reports a rebuild blocked by an unfinished delivery as a conflict", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(Date.UTC(2100, 0, 3))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* undelivered
        const id = yield* db.transaction((tx) => publish(tx, { app, name: "storage.object.created", id: randomUUID() }))
        const request = { action: "rebuild", preview: false, reason: "Refresh the projection" } as const

        assert.deepEqual(yield* recover(id, actor, request), ["search.rebuild"])
        const rebuilding = (yield* reserve("search.rebuild")).find((item) => item.event.id === id)
        assert.isDefined(rebuilding)
        assert.isTrue(yield* acknowledge(rebuilding!, "retry"))
        yield* recover(id, actor, request).pipe(expectFailure({ _tag: "EventError", reason: "Conflict" }))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("reports only changes across concurrent scheduler starts", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      yield* Effect.all([observeApplications([app]), observeApplications([app])], { concurrency: 2 })
      yield* observeApplications([])
      const enabled = yield* list({ name: "application.enabled" })
      const disabled = yield* list({ name: "application.disabled" })
      assert.deepEqual(enabled.map((row) => row.resourceId), [app])
      assert.deepEqual(disabled.map((row) => row.revision), [2])
    }).pipe(Effect.provide(runtime))
  }))
})
