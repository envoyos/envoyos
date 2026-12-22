import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { rules } from "@envoyos/events/Schema"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber } from "effect"
import { FetchHttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { tick } from "../../src/modules/events/Automations.ts"
import { publishInstalled } from "../../src/modules/events/Publish.ts"
import { change, overview } from "../../src/modules/events/Rules.ts"
import { receiver } from "../fixtures/Model.ts"
import { freshOwner } from "../fixtures/Owner.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const grants = ["events.publish"]

// Seeds a fresh owner and a Journal installation of its own, because the stale-grant case changes the installation.
// `rule` saves a rule that waits one minute for approval and then notifies, at most `daily` times a day.
const journal = Effect.gen(function*() {
  const db = yield* Database
  const { id } = yield* freshOwner
  const actor = { owner: id, trace: randomUUID(), apps: ["alpha"], fresh: true }
  const slug = "journal-" + randomUUID().slice(0, 8)

  // `tick` runs the due executions of every owner, so earlier cases' rules stop here.
  yield* db.update(rules).set({ paused: true })

  const [app] = yield* db.insert(installations).values({
    id: InstallationId.make(randomUUID()),
    slug,
    origin: "https://" + slug + ".example.org",
    publisher: "test",
    digest: randomUUID(),
    credential: randomUUID(),
    grants,
    healthy: true,
    status: "active",
    revision: 1,
    release: {
      version: "1.0.0",
      manifestDigest: "test",
      image: "test",
      apiMajor: 1,
      schema: { min: 1, max: 1 },
      features: ["postgres"],
      manifest: {
        id: "journal",
        name: "Journal",
        description: "Journal",
        version: "1.0.0",
        format: 1,
        capabilities: { required: grants, optional: [] },
        events: [{ name: "entry.created", version: 1, resource: "entry", fields: ["title"] }]
      }
    }
  }).returning()

  const definition = {
    source: app.id,
    topic: slug + ".entry.created",
    version: 1,
    name: "Notify",
    daily: 3,
    maxCost: 0,
    steps: [{ _tag: "approval", minutes: 1 }, { _tag: "notify", title: "Created" }]
  } as const

  const rule = Effect.fnUntraced(function*(daily: number = definition.daily) {
    const saved = yield* change(id, { _tag: "save", revision: 0, definition: { ...definition, daily } })
    if (!("id" in saved)) return yield* Effect.die("Expected a saved rule")

    return saved
  })

  const publish = (key = randomUUID(), fields: Record<string, string> = { title: "first" }) =>
    publishInstalled(actor, app, "entry.created", {
      key,
      id: "entry",
      version: 1,
      revision: 1,
      name: "entry.created",
      fields
    })

  const find = (event: string) =>
    overview(id).pipe(Effect.map(({ recent }) => recent.find((execution) => execution.event === event)!))

  // The outbox trigger stamps events with PostgreSQL time, so the dispatcher clock moves past the event first.
  const dispatch = Effect.fnUntraced(function*(event: string) {
    yield* TestClock.setTime(Math.max(yield* Clock.currentTimeMillis, (yield* find(event)).due) + 2000)
    yield* tick

    return yield* find(event)
  })

  const approve = (execution: string) => change(id, { _tag: "decide", id: execution, step: 0, approve: true })

  return { db, id, actor, app, definition, rule, publish, find, dispatch, approve }
})

const inWorkspace = Effect.fnUntraced(function*<A, E, R>(test: Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres
  const { services } = yield* receiver

  // Set the clock before the pool starts: moving it later would fire the pool's own timers.
  yield* TestClock.setTime(Date.UTC(2026, 11, 19, 9))

  return yield* test.pipe(Effect.provide([runtime, services, FetchHttpClient.layer, NodeServices.layer]))
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed events", (it) => {
  it.effect("rejects a rule that filters on a field the event does not declare", () =>
    inWorkspace(Effect.gen(function*() {
      const { id, definition } = yield* journal

      yield* change(id, {
        _tag: "preview",
        definition: { ...definition, filter: { field: "event.secret", equals: "x" } }
      }).pipe(expectFailure({ _tag: "EventError", reason: "Invalid" }))
    })))

  // Only resuming makes held executions due, so only resuming wakes the task.
  it.effect("wakes the automation task when a rule resumes but not when it pauses", () =>
    inWorkspace(Effect.gen(function*() {
      const { id, rule } = yield* journal
      const saved = yield* rule()
      const pause = (paused: boolean) => change(id, { _tag: "pause", id: saved.id, revision: 1, paused })

      assert.notInclude(yield* wakes(pause(true)), "automations")
      assert.include(yield* wakes(pause(false)), "automations")
    })))

  it.effect("returns the first event for a repeated publication key", () =>
    inWorkspace(Effect.gen(function*() {
      const { publish } = yield* journal
      const key = randomUUID()

      const event = yield* publish(key)

      assert.equal(yield* publish(key), event)
    })))

  it.effect("refuses a repeated publication key with different fields", () =>
    inWorkspace(Effect.gen(function*() {
      const { publish } = yield* journal
      const key = randomUUID()

      yield* publish(key)

      yield* publish(key, { title: "other" }).pipe(expectFailure({ _tag: "ServiceError", reason: "Conflict" }))
    })))

  it.effect("denies a publication with a field the event does not declare", () =>
    inWorkspace(Effect.gen(function*() {
      const { publish } = yield* journal

      yield* publish(randomUUID(), { secret: "private" }).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )
    })))

  it.effect("holds an execution for approval and completes it once approved", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()

      const held = yield* dispatch(event)
      assert.equal(held.state, "approval")

      yield* approve(held.id)
      yield* tick
      assert.equal((yield* find(event)).state, "completed")
    })))

  it.effect("dispatches an event that commits after a newer event was dispatched", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, actor, app, rule, publish, find, dispatch } = yield* journal
      yield* rule()

      // Commit a newer event while the earlier trigger is still invisible to the dispatcher.
      const inserted = yield* Deferred.make<void>()
      const release = yield* Deferred.make<void>()
      const earlier = yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const pending = yield* publishInstalled(actor, app, "entry.created", {
            key: randomUUID(),
            id: "earlier",
            version: 1,
            revision: 1,
            name: "entry.created",
            fields: {}
          }, tx)

          yield* Deferred.succeed(inserted, undefined)
          yield* Deferred.await(release)

          return pending
        })
      ).pipe(Effect.forkChild)
      yield* Deferred.await(inserted)
      assert.equal((yield* dispatch(yield* publish())).state, "approval")

      yield* Deferred.succeed(release, undefined)
      const event = yield* Fiber.join(earlier)
      yield* tick

      assert.equal((yield* find(event)).state, "approval")
    })))

  it.effect("expires an approved execution that resumes after its approval window", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()
      yield* approve((yield* dispatch(event)).id)

      yield* TestClock.adjust("61 seconds")
      yield* tick

      assert.equal((yield* find(event)).state, "expired")
    })))

  it.effect("denies an approved execution after its source loses the grant", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, app, rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()
      yield* approve((yield* dispatch(event)).id)

      yield* db.update(installations).set({ revision: 2, grants: [] }).where(eq(installations.id, app.id))
      yield* tick

      assert.equal((yield* find(event)).state, "denied")
    })))

  it.effect("refuses publication from an installation that lost the grant", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, app, publish } = yield* journal

      yield* db.update(installations).set({ revision: 2, grants: [] }).where(eq(installations.id, app.id))

      yield* publish().pipe(expectFailure({ _tag: "ServiceError", reason: "Denied" }))
    })))

  it.effect("limits a rule to its daily number of starts", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, dispatch } = yield* journal
      yield* rule(1)
      const first = yield* publish()
      const second = yield* publish()

      assert.equal((yield* dispatch(first)).state, "approval")
      yield* tick
      assert.equal((yield* find(second)).state, "limited")
    })))
})
