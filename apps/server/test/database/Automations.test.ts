import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { Database } from "@envoyos/database/Database"
import { rules } from "@envoyos/events/Schema"
import * as Inbox from "@envoyos/notifications/Inbox"
import { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import type { Provided } from "@envoyos/sdk/Operations"
import { expectFailure } from "@envoyos/testing/Failures"
import { list } from "@envoyos/workflows/Approvals"
import { permitted } from "@envoyos/workflows/leases/Proofs"
import { policies, runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber, Schema } from "effect"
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

const grants = ["events.publish", "jobs.run"]

const job = (name: string) =>
  make({
    name,
    version: 1,
    timeout: 300000,
    attempts: 1,
    concurrency: 1,
    input: Schema.Struct({ title: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })

// Journal files entries for automations and offers `archive_entries` to other apps only.
const provides: Array<Provided> = [
  {
    name: "file_entry",
    version: 1,
    job: "entry.file",
    title: "File entry",
    description: "Files an entry.",
    risk: "write",
    audiences: ["automations"]
  },
  {
    name: "archive_entries",
    version: 1,
    job: "entry.archive",
    title: "Archive entries",
    description: "Archives entries.",
    risk: "write",
    audiences: ["apps"]
  }
]

// Seeds a fresh owner and a Journal installation of its own, because the stale-grant case changes the installation.
// `rule` saves a rule that waits one minute for approval and then notifies, at most `daily` times a day.
// `withdraw` rewrites Journal's release so `file_entry` is provided to other apps only, at the same revision, so the
// pinned revision still matches and only the operation check can refuse the step.
const journal = Effect.gen(function*() {
  const db = yield* Database
  const { id } = yield* freshOwner
  const actor = { owner: id, trace: randomUUID(), apps: ["alpha"], fresh: true }
  const slug = "journal-" + randomUUID().slice(0, 8)

  // `tick` runs the due executions of every owner, so earlier cases' rules stop here.
  yield* db.update(rules).set({ paused: true })

  const installation = {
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
      format: 1,
      issued: 0,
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
        profile: "background",
        capabilities: { required: grants, optional: [] },
        events: [{ name: "entry.created", version: 1, resource: "entry", fields: ["title"] }],
        jobs: [job("entry.file"), job("entry.archive")],
        provides
      }
    }
  } satisfies Omit<typeof installations.$inferInsert, "id">
  const [app] = yield* db.insert(installations).values({ ...installation, id: InstallationId.make(randomUUID()) })
    .returning()

  // Uninstalls Journal and installs the same release again under a new installation id.
  const reinstall = Effect.fnUntraced(function*(publisher: string) {
    yield* db.delete(installations).where(eq(installations.slug, slug))
    const [again] = yield* db.insert(installations).values({
      ...installation,
      id: InstallationId.make(randomUUID()),
      credential: randomUUID(),
      publisher
    }).returning()

    return again
  })

  const definition = {
    source: slug,
    topic: slug + ".entry.created",
    version: 1,
    name: "Notify",
    daily: 3,
    maxCost: 0,
    steps: [{ _tag: "approval", id: "approve", minutes: 1 }, { _tag: "notify", id: "notify", title: "Created" }]
  } as const

  const rule = Effect.fnUntraced(function*(daily: number = definition.daily) {
    const saved = yield* change(id, { _tag: "save", revision: 0, definition: { ...definition, daily } })
    if (!("id" in saved)) return yield* Effect.die("Expected a saved rule")

    return saved
  })

  const publish = (key = randomUUID(), fields: Record<string, string> = { title: "first" }, from = app) =>
    publishInstalled(actor, from, "entry.created", {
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

  const operation = (name: string) =>
    change(id, {
      _tag: "save",
      revision: 0,
      definition: {
        ...definition,
        steps: [{
          _tag: "operation",
          id: "file",
          app: slug,
          operation: name,
          version: 1,
          mapping: { title: "event.title" }
        }]
      }
    })

  const withdraw = db.update(installations).set({
    release: {
      ...app.release,
      manifest: {
        ...app.release.manifest,
        provides: provides.map((item) => item.name === "file_entry" ? { ...item, audiences: ["apps"] } : item)
      }
    }
  }).where(eq(installations.id, app.id))

  // The same release, with `file_entry` asking the owner on every call.
  const ask = db.update(installations).set({
    release: {
      ...app.release,
      manifest: {
        ...app.release.manifest,
        provides: provides.map((item) => item.name === "file_entry" ? { ...item, approval: "always" as const } : item)
      }
    }
  }).where(eq(installations.id, app.id))

  return { db, id, actor, app, definition, rule, publish, find, dispatch, approve, operation, withdraw, ask, reinstall }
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

  it.effect("rejects a rule step whose job the app does not provide to automations", () =>
    inWorkspace(Effect.gen(function*() {
      const { operation } = yield* journal

      yield* operation("archive_entries").pipe(expectFailure({ _tag: "Missing" }))
    })))

  it.effect("submits a provided operation step as its job under the automation proof", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, id, app, operation, publish, dispatch } = yield* journal
      yield* operation("file_entry")

      const execution = yield* dispatch(yield* publish())
      assert.equal(execution.state, "waiting")

      const [run] = yield* db.select().from(runs).where(eq(runs.id, RunId.make(execution.history[0].reference!)))
      assert.deepInclude(run, {
        app: app.id,
        principal: id,
        job: "entry.file",
        input: { title: "first" },
        checkpoint: {
          _tag: "AutomationProof",
          automation: execution.id,
          step: 0,
          operation: { name: "file_entry", version: 1 }
        }
      })
    })))

  // A step waiting on a provider backs off to a minute between polls, so the run's end wakes it instead.
  it.effect("wakes a waiting operation step when its job finishes, and finishes the run without waiting", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, operation, publish, find, dispatch } = yield* journal
      yield* operation("file_entry")

      const event = yield* publish()
      const execution = yield* dispatch(event)
      const reference = RunId.make(execution.history[0].reference!)

      const finish = db.update(runs).set({ status: "completed", output: { filed: "yes" } }).where(
        eq(runs.id, reference)
      )
      assert.include(yield* wakes(finish), "automations")

      yield* tick
      const done = yield* find(event)
      assert.equal(done.state, "completed")
    })))

  it.effect("retries an operation step while the provider's worker drains, and submits it once the worker resumes", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, app, operation, publish, find, dispatch } = yield* journal
      yield* operation("file_entry")
      const state = (value: "active" | "draining") =>
        db.insert(policies).values({
          app: app.id,
          state: value,
          concurrency: 1,
          capacity: 10,
          startMinute: 0,
          endMinute: 1440,
          timezone: "UTC",
          revision: 1
        }).onConflictDoUpdate({ target: policies.app, set: { state: value } })

      yield* state("draining")
      const event = yield* publish()
      assert.equal((yield* dispatch(event)).state, "waiting")

      yield* state("active")
      yield* TestClock.adjust("3 seconds")
      yield* tick

      const execution = yield* find(event)
      assert.equal(execution.state, "waiting")
      assert.isString(execution.history.at(-1)?.reference)
    })))

  it.effect("holds an operation step for the owner when the provider always asks, though the rule has no approval step", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, id, app, operation, publish, dispatch, ask } = yield* journal
      yield* ask
      yield* operation("file_entry")

      const execution = yield* dispatch(yield* publish())
      assert.equal(execution.state, "waiting")

      const reference = RunId.make(execution.history[0].reference!)
      const [run] = yield* db.select().from(runs).where(eq(runs.id, reference))
      assert.strictEqual(run?.status, "waiting_approval")
      assert.isTrue((yield* list(id)).some((item) => item.run === reference))

      // Even a run moved past the approval without a decision is refused at handoff.
      yield* db.update(runs).set({ status: "waiting_capacity", generation: 2 }).where(eq(runs.id, reference))
      const handoff = yield* db.transaction((tx) =>
        Effect.gen(function*() {
          const [installation] = yield* tx.select().from(installations).where(eq(installations.id, app.id))
          const [row] = yield* tx.select().from(runs).where(eq(runs.id, reference))

          return yield* permitted(tx, {
            app: app.id,
            now: yield* Clock.currentTimeMillis,
            installation,
            allowed: () => Effect.succeed(false)
          }, row)
        })
      )
      assert.isFalse(handoff)
    })))

  it.effect("denies a provided operation step once the release stops providing it to automations", () =>
    inWorkspace(Effect.gen(function*() {
      const { operation, publish, dispatch, withdraw } = yield* journal
      yield* operation("file_entry")
      const event = yield* publish()

      yield* withdraw

      assert.equal((yield* dispatch(event)).state, "denied")
    })))

  it.effect("stops handing over an automation run whose operation is no longer provided to automations", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, app, operation, publish, dispatch, withdraw } = yield* journal
      yield* operation("file_entry")
      const execution = yield* dispatch(yield* publish())
      const handoff = db.transaction((tx) =>
        Effect.gen(function*() {
          const [installation] = yield* tx.select().from(installations).where(eq(installations.id, app.id))
          const [run] = yield* tx.select().from(runs).where(eq(runs.id, RunId.make(execution.history[0].reference!)))

          return yield* permitted(tx, {
            app: app.id,
            now: yield* Clock.currentTimeMillis,
            installation,
            allowed: () => Effect.succeed(false)
          }, run)
        })
      )
      assert.isTrue(yield* handoff)

      yield* withdraw

      assert.isFalse(yield* handoff)
    })))

  it.effect("holds an execution for approval and completes it once approved", () =>
    inWorkspace(Effect.gen(function*() {
      const { id, rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()

      const held = yield* dispatch(event)
      assert.equal(held.state, "approval")
      assert.deepEqual((yield* Inbox.list(id, {})).map((item) => item.content.title), ["Approve Notify"])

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

  it.effect("expires an approved execution that resumes at the end of its approval window", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()
      yield* approve((yield* dispatch(event)).id)

      yield* TestClock.adjust("60 seconds")
      yield* tick

      assert.equal((yield* find(event)).state, "expired")
    })))

  it.effect("starts an approved execution in the last millisecond of its approval window", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, dispatch, approve } = yield* journal
      yield* rule()
      const event = yield* publish()
      yield* approve((yield* dispatch(event)).id)

      yield* TestClock.adjust("59999 millis")
      yield* tick

      assert.equal((yield* find(event)).state, "completed")
    })))

  it.effect("keeps a rule on its app after the same publisher reinstalls it", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, dispatch, reinstall } = yield* journal
      yield* rule()
      const again = yield* reinstall("test")

      assert.equal((yield* dispatch(yield* publish(randomUUID(), { title: "first" }, again))).state, "approval")
    })))

  it.effect("ignores events from an app of the same id installed from another publisher", () =>
    inWorkspace(Effect.gen(function*() {
      const { rule, publish, find, reinstall } = yield* journal
      yield* rule()
      const other = yield* reinstall("other")

      assert.isUndefined(yield* find(yield* publish(randomUUID(), { title: "first" }, other)))
    })))

  it.effect("lists each provided operation's risk and approval in the catalogue", () =>
    inWorkspace(Effect.gen(function*() {
      const { id, app, ask } = yield* journal
      const operation = overview(id).pipe(
        Effect.map(({ apps }) => apps.find((item) => item.id === app.slug)!.operations[0])
      )
      assert.containsSubset(yield* operation, { name: "file_entry", risk: "write" })
      assert.notProperty(yield* operation, "approval")

      yield* ask

      assert.containsSubset(yield* operation, { name: "file_entry", approval: "always" })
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
