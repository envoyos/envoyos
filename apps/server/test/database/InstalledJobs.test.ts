/**
 * Submission, leasing, redelivery and batch claims of an installed app's background jobs.
 */
import { assert, describe, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { Batch } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { inspect, submit } from "@envoyos/workflows/Installed"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { pendingWork } from "@envoyos/workflows/Runs"
import { runs } from "@envoyos/workflows/Schema"
import { quarantine } from "@envoyos/workflows/Transitions"
import { change, inspect as workerStatus } from "@envoyos/workflows/WorkerPolicies"
import { eq } from "drizzle-orm"
import { Deferred, Effect, Fiber, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { alphaItems } from "../../src/modules/fixtures/Schema.ts"
import { widgetResult } from "../../src/modules/system/Widgets.ts"
import { createDocument, documentRequest, installedWorker, seedNotes } from "../fixtures/InstalledWorker.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const notes = Effect.gen(function*() {
  const seeded = yield* seedNotes()
  const worker = yield* installedWorker(seeded.installation, seeded.token)

  return { ...seeded, ...worker, app: seeded.installation.id, account: seeded.actor.id }
})

const policy = {
  capacity: 2,
  state: "paused" as const,
  revision: 0,
  startMinute: 0,
  endMinute: 1440,
  concurrency: 2,
  timezone: "UTC"
}

const dispatchStatus = (app: string) =>
  Effect.map(workerStatus(), (rows) => rows.find((item) => item.app === app)?.dispatch)

layer(Postgres.layer, { timeout: "90 seconds" })("Installed jobs", (it) => {
  describe("widget actions", () => {
    const widget = Effect.gen(function*() {
      const context = yield* notes
      const key = randomUUID()
      const goal = (action: string, revision = 1) =>
        context.db.transaction((tx) =>
          widgetResult({
            installation: context.app,
            revision,
            key,
            input: { widget: "goal", settings: {}, action: { id: action, value: true } }
          }).pipe(asRequest({
            tx,
            actor: context.actor,
            origin: "local",
            traceId: randomUUID(),
            now: 1,
            apps: []
          }))
        )

      return { ...context, goal }
    })

    it.effect("refuses an action the widget does not declare", () =>
      inRuntime(Effect.gen(function*() {
        const { goal } = yield* widget

        yield* goal("document.create").pipe(expectFailure({ _tag: "Missing" }))
      })))

    it.effect("refuses an action against another installation revision", () =>
      inRuntime(Effect.gen(function*() {
        const { goal } = yield* widget

        yield* goal("complete", 2).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
      })))

    it.effect("queues one run for a repeated action and returns its snapshot once complete", () =>
      inRuntime(Effect.gen(function*() {
        const { goal, claim, poll } = yield* widget

        assert.isNull(yield* goal("complete"))
        assert.isNull(yield* goal("complete"))

        const assignment = yield* claim
        if (!assignment || assignment === true) return assert.fail("Expected a widget action")
        assert.strictEqual(assignment.job, "document.complete")
        assert.isNull(yield* claim)

        const output = { values: { done: true } }
        yield* poll({ _tag: "Complete", id: assignment.id, generation: assignment.generation, output })

        assert.deepStrictEqual(yield* goal("complete"), output)
      })))
    it.effect("fails at claim an action whose operation the release no longer provides to Home", () =>
      inRuntime(Effect.gen(function*() {
        const { db, app, installation, goal, claim } = yield* widget

        assert.isNull(yield* goal("complete"))

        // The revision stays, so only the proof check can refuse the queued run.
        const { manifest } = installation.release
        yield* db.update(installations).set({
          release: {
            ...installation.release,
            manifest: {
              ...manifest,
              provides: (manifest.provides ?? []).map((item) =>
                item.name === "complete" ? { ...item, audiences: ["apps" as const] } : item
              )
            }
          }
        }).where(eq(installations.id, app))

        assert.isNull(yield* claim)

        const [run] = yield* db.select().from(runs).where(eq(runs.app, app))
        assert.containsSubset(run, {
          status: "failed",
          failure: "Denied",
          checkpoint: { _tag: "HomeProof", operation: "complete", version: 1, widget: "goal", action: "complete" }
        })
      })))
  })

  it.effect("refuses a worker that presents another credential", () =>
    inRuntime(Effect.gen(function*() {
      const { poll } = yield* notes

      yield* poll({ _tag: "Claim" }, randomUUID()).pipe(expectFailure({ _tag: "Unauthorized" }))
    })))

  it.effect("refuses a submission whose input breaks the job schema", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account } = yield* notes

      yield* submit(app, account, { ...documentRequest(), input: { title: 0 } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Invalid" })
      )
    })))

  it.effect("refuses a second submission with the same key and other input", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account } = yield* notes
      const request = documentRequest()

      yield* submit(app, account, request)

      yield* submit(app, account, { ...request, input: { title: "Different" } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Conflict" })
      )
    })))

  it.effect("returns the completed run for a repeated submission", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes
      const request = documentRequest()
      const row = yield* submit(app, account, request)
      assert.containsSubset(yield* claim, { id: row.id })

      yield* poll({ _tag: "Complete", id: row.id, generation: 1, output: { id: row.id } })

      assert.containsSubset(yield* submit(app, account, request), { id: row.id, status: "completed" })
    })))

  it.effect("carries the submitting span to the worker's assignment", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim } = yield* notes
      const row = yield* submit(app, account, documentRequest()).pipe(Effect.withSpan("Notes.create"))

      const assignment = yield* claim
      if (!assignment || assignment === true) return assert.fail("Expected an assignment")

      assert.isNotNull(row.originatingSpan)
      assert.strictEqual(assignment.traceId + ":" + assignment.parentSpanId, row.originatingSpan)
    })))

  it.effect("refuses a worker policy with no concurrency", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account } = yield* notes

      // The service applies the protocol bounds, so a caller that skips HTTP validation cannot store a zero limit.
      yield* change(account, app, { ...policy, concurrency: 0 }).pipe(
        expectFailure({ _tag: "JobError", reason: "Invalid" })
      )
    })))

  it.effect("holds queued runs while the worker policy is paused", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim } = yield* notes
      const row = yield* submit(app, account, documentRequest())

      yield* change(account, app, policy)

      assert.containsSubset(yield* dispatchStatus(app), { reason: "paused", queued: 1, active: 0 })
      assert.isNull(yield* claim)

      yield* change(account, app, { ...policy, state: "active", revision: 1 })

      assert.containsSubset(yield* claim, { id: row.id })
    })))

  it.effect("redelivers committed work under a new generation without inserting its record twice", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, claim, poll } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      const apply = Effect.gen(function*() {
        const assignment = yield* claim
        if (!assignment || assignment === true) return assert.fail("Expected an assignment")

        return yield* db.insert(alphaItems).values({ id: assignment.id, message: "First" }).onConflictDoNothing()
          .returning()
      })

      // Lose the worker after the commit. A retry with the same operation ID must not insert another record.
      const committed = yield* Deferred.make<void>()
      const interrupted = yield* Effect.forkChild(
        apply.pipe(Effect.andThen(Deferred.succeed(committed, undefined)), Effect.andThen(Effect.never))
      )
      yield* Deferred.await(committed)
      yield* Fiber.interrupt(interrupted)

      yield* TestClock.adjust("46 seconds")
      yield* recoverInstalled()
      yield* TestClock.adjust("6 seconds")

      assert.lengthOf(yield* apply, 0)
      assert.strictEqual(yield* poll({ _tag: "Complete", id: row.id, generation: 2, output: { id: row.id } }), true)
      assert.lengthOf(yield* db.select().from(alphaItems).where(eq(alphaItems.id, row.id)), 1)
    })))

  it.effect("refuses a lapsed generation's service call and completion", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: row.id, generation: 1 })
      const service = {
        _tag: "Service" as const,
        capability: "notifications.send" as const,
        resource: "summary.ready",
        payload: {},
        id: row.id,
        generation: 1
      }

      yield* TestClock.adjust("46 seconds")

      yield* poll(service).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))

      yield* recoverInstalled()
      yield* TestClock.adjust("6 seconds")
      assert.containsSubset(yield* claim, { id: row.id, generation: 2 })

      yield* poll({ _tag: "Complete", id: row.id, generation: 1, output: { id: row.id } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Conflict" })
      )
      assert.strictEqual(yield* poll({ ...service, generation: 2 }), true)
    })))

  it.effect("refuses a service call after the run completes", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: row.id })

      yield* poll({ _tag: "Complete", id: row.id, generation: 1, output: { id: row.id } })

      yield* poll({
        _tag: "Service",
        capability: "notifications.send",
        resource: "summary.ready",
        payload: {},
        id: row.id,
        generation: 1
      }).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
    })))

  it.effect("allows a service call only for a capability the job declares", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: row.id })
      const service = {
        _tag: "Service" as const,
        capability: "notifications.send" as const,
        resource: "summary.ready",
        payload: {},
        id: row.id,
        generation: 1
      }

      assert.strictEqual(yield* poll(service), true)

      // The installation holds events.publish, but document.create does not declare it.
      yield* poll({ ...service, capability: "events.publish" }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
    })))

  it.effect("indexes a search record from a job that declares search.index", () =>
    inRuntime(Effect.gen(function*() {
      const indexer = { ...createDocument, name: "note.index", capabilities: ["search.index"] }
      const seeded = yield* seedNotes([indexer], ["search.index"])
      const { claim, post } = yield* installedWorker(seeded.installation, seeded.token)
      const indexing = yield* submit(seeded.installation.id, seeded.actor.id, {
        ...documentRequest(),
        job: indexer.name
      })
      const creating = yield* submit(seeded.installation.id, seeded.actor.id, documentRequest())
      // A claim leases one run, so each run takes its own.
      yield* claim
      yield* claim
      const service = {
        _tag: "Service" as const,
        capability: "search.index" as const,
        resource: "note",
        payload: { kind: "note", id: "n1", revision: 1, title: "Plan", text: "", path: "/notes/n1", deleted: false },
        id: indexing.id,
        generation: 1
      }

      const indexed = yield* post(service)
      assert.strictEqual(indexed.status, 200)
      assert.deepStrictEqual(yield* Effect.promise(() => indexed.json()), { value: true })
      // The installation holds search.index, but document.create does not declare it.
      assert.strictEqual((yield* post({ ...service, id: creating.id })).status, 403)
    })))

  it.effect("refuses completion output that breaks the job schema", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: row.id })

      yield* poll({ _tag: "Complete", id: row.id, generation: 1, output: { id: 0 } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Invalid" })
      )
    })))

  describe("worker route", () => {
    const leased = Effect.gen(function*() {
      const context = yield* notes
      const row = yield* submit(context.app, context.account, documentRequest())
      assert.containsSubset(yield* context.claim, { id: row.id })
      const service = {
        _tag: "Service" as const,
        capability: "notifications.send" as const,
        resource: "summary.ready",
        payload: {},
        id: row.id,
        generation: 1
      }

      return { ...context, row, service }
    })

    it.effect("refuses a notification for a category the release does not declare", () =>
      inRuntime(Effect.gen(function*() {
        const { post, service } = yield* leased
        const alert = { category: service.resource, title: "Summary", summary: "Ready", urgency: "normal" }

        assert.strictEqual((yield* post(service)).status, 403)
        assert.strictEqual((yield* post({ ...service, payload: { ...alert, dedupe: "summary" } })).status, 403)
      })))

    it.effect("refuses a service call for a generation the run has not reached", () =>
      inRuntime(Effect.gen(function*() {
        const { post, service } = yield* leased

        assert.strictEqual((yield* post({ ...service, generation: 2 })).status, 409)
      })))

    it.effect("renews a live lease", () =>
      inRuntime(Effect.gen(function*() {
        const { post, row } = yield* leased

        assert.strictEqual((yield* post({ _tag: "Renew", id: row.id, generation: 1 })).status, 200)
      })))

    it.effect("fails a run at once when its output breaks the job schema", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, post, row } = yield* leased

        const response = yield* post({ _tag: "Complete", id: row.id, generation: 1, output: { id: 0 } })

        // A retry after the lease expires would fail the same way, so the run fails now.
        assert.strictEqual(response.status, 422)
        assert.containsSubset(yield* inspect(app, account, row.id), { status: "failed", failure: "WorkerFailed" })
      })))
  })

  describe("batch claims", () => {
    const batch = Effect.gen(function*() {
      const context = yield* notes
      const takeBatch = Effect.gen(function*() {
        const response = yield* context.post({ _tag: "Claim", availability: { capacity: 4, observed: 0 } })
        assert.strictEqual(response.status, 200)

        return yield* Schema.decodeUnknownEffect(Batch)(yield* Effect.promise(() => response.json()))
      })
      const drafts = yield* Effect.all([
        submit(context.app, context.account, documentRequest()),
        submit(context.app, context.account, documentRequest())
      ])

      return { ...context, takeBatch, drafts }
    })

    it.effect("gives one job at most one slot", () =>
      inRuntime(Effect.gen(function*() {
        const { app, takeBatch, drafts } = yield* batch

        const one = yield* takeBatch

        assert.lengthOf(one.assignments, 1)
        assert.include(drafts.map((draft) => draft.id), one.assignments[0].id)
        assert.containsSubset(yield* dispatchStatus(app), { active: 1, queued: 1, reason: "capacity" })
      })))

    it.effect("fills a free slot with another eligible job", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, takeBatch, drafts, poll } = yield* batch
        const [first] = (yield* takeBatch).assignments
        yield* poll({ _tag: "Complete", id: first.id, generation: 1, output: { id: first.id } })
        const exported = yield* submit(app, account, { ...documentRequest(), job: "document.export" })

        const pair = yield* takeBatch

        const waiting = drafts.find((draft) => draft.id !== first.id)!
        assert.sameMembers(pair.assignments.map((assignment) => assignment.id), [exported.id, waiting.id])
        assert.containsSubset(yield* dispatchStatus(app), { active: 2, queued: 0, reason: "running" })
      })))

    it.effect("reports the worker idle once every claimed run completes", () =>
      inRuntime(Effect.gen(function*() {
        const { app, takeBatch, poll } = yield* batch
        const [first] = (yield* takeBatch).assignments
        yield* poll({ _tag: "Complete", id: first.id, generation: 1, output: { id: first.id } })
        const [second] = (yield* takeBatch).assignments

        yield* poll({ _tag: "Complete", id: second.id, generation: 1, output: { id: second.id } })

        assert.containsSubset(yield* dispatchStatus(app), { active: 0, queued: 0, reason: "idle" })
      })))
  })

  it.effect("keeps an in-flight run on its job version's retry budget after a release adds a stricter one", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, installation, claim } = yield* notes
      const { release } = installation
      const older = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: older.id, version: 1 })

      yield* db.update(installations).set({
        // A real release change gets a new descriptor digest, which also fences the worker's release cache.
        digest: randomUUID(),
        release: {
          ...release,
          manifest: {
            ...release.manifest,
            jobs: [{ ...createDocument, version: 2, attempts: 1 }, ...release.manifest.jobs!]
          }
        }
      }).where(eq(installations.id, app))
      yield* TestClock.adjust("46 seconds")
      yield* recoverInstalled()

      assert.containsSubset(yield* inspect(app, account, older.id), { status: "retrying", failure: "LeaseExpired" })
    })))

  it.effect("refuses claims, submissions and inspections once the grants are withdrawn", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, claim } = yield* notes
      const request = documentRequest()
      const pending = yield* submit(app, account, request)

      yield* db.update(installations).set({ revision: 2, grants: [] }).where(eq(installations.id, app))

      yield* claim.pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
      yield* submit(app, account, { ...request, key: randomUUID() }).pipe(
        expectFailure({ _tag: "JobError", reason: "Denied" })
      )
      yield* recoverInstalled()
      yield* inspect(app, account, pending.id).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
    })))

  it.effect("abandons a run that recovery set aside once its deadline passes, without keeping the app busy", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account, claim } = yield* notes
      const row = yield* submit(app, account, documentRequest())
      assert.containsSubset(yield* claim, { id: row.id })

      yield* quarantine(row.id)

      assert.containsSubset(yield* inspect(app, account, row.id), { status: "reconciling" })
      assert.isFalse((yield* db.transaction(pendingWork)).get(app)?.busy ?? false)

      yield* TestClock.adjust(createDocument.timeout + 1000)
      yield* recoverInstalled()

      assert.containsSubset(yield* inspect(app, account, row.id), { status: "failed", failure: "Abandoned" })
    })))
})
