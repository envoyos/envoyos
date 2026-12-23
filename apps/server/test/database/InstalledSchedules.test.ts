/**
 * Owner schedules, periodic jobs and declared recurring jobs of an installed app.
 */
import { assert, describe, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { allowedTool } from "@envoyos/mcp/Installed"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { make } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { cancel, inspect, submit } from "@envoyos/workflows/Installed"
import { dispatch } from "@envoyos/workflows/Leases"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { change as revise, create, history, list, trigger } from "@envoyos/workflows/Schedules"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { tick } from "@envoyos/workflows/scheduling/Tick"
import { policies } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { seedInstallation } from "../fixtures/Installation.ts"
import { createDocument, installedWorker, seedNotes } from "../fixtures/InstalledWorker.ts"
import { asRequest } from "../fixtures/Request.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const periodic = make({
  name: "document.tick",
  version: 1,
  timeout: 60000,
  intervalMinutes: 1,
  concurrency: 1,
  attempts: 1,
  input: Schema.Struct({ scheduled: Schema.optionalKey(Schema.Boolean) }),
  output: Schema.Boolean,
  optionalCapabilities: ["notifications.send", "telegram.commands"]
})

const recurring = make({
  name: "document.cleanup",
  version: 1,
  timeout: 60000,
  concurrency: 1,
  attempts: 1,
  recurring: { rule: { kind: "interval", everyMs: 60000 } },
  input: Schema.Struct({ prune: Schema.optionalKey(Schema.Boolean) }),
  output: Schema.Boolean
})

const notes = Effect.fnUntraced(function*(jobs: Parameters<typeof seedNotes>[0] = []) {
  const seeded = yield* seedNotes(jobs)
  const worker = yield* installedWorker(seeded.installation, seeded.token)

  return { ...seeded, ...worker, app: seeded.installation.id, account: seeded.actor.id }
})

const everyMinute = (app: string) => ({
  app,
  job: createDocument.name,
  input: { title: "First" },
  expiresAfterMs: 60000,
  misfire: "catch_up_once" as const,
  rule: { kind: "interval" as const, everyMs: 60000 }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed schedules", (it) => {
  it.effect("submits one run when two ticks race for a due schedule", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim } = yield* notes()
      const scheduled = yield* create(account, {
        ...everyMinute(app),
        rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 5000 }
      })
      yield* TestClock.adjust("6 seconds")

      yield* Effect.all([tick(submitScheduled, []), tick(submitScheduled, [])], { concurrency: 2 })

      const occurrences = yield* history(account, scheduled.id)
      assert.lengthOf(occurrences, 1)
      assert.containsSubset(yield* claim, { id: occurrences[0].run })
    })))

  it.effect("refuses the completion of a scheduled run the owner cancelled", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, claim, poll } = yield* notes()
      const scheduled = yield* create(account, {
        ...everyMinute(app),
        rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 5000 }
      })
      yield* TestClock.adjust("6 seconds")
      yield* tick(submitScheduled, [])
      const [{ run }] = yield* history(account, scheduled.id)
      assert.containsSubset(yield* claim, { id: run })

      yield* cancel(app, account, run)

      yield* poll({ _tag: "Complete", id: run, generation: 1, output: { id: run } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Conflict" })
      )
      yield* recoverInstalled()
      assert.strictEqual((yield* inspect(app, account, run)).status, "cancelled")
    })))

  it.effect("pauses a schedule whose owner is gone instead of running it", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account } = yield* notes()
      const orphan = yield* create(account, everyMinute(app))
      const former = OwnerId.make(randomUUID())
      yield* db.update(schedules).set({ owner: former }).where(eq(schedules.id, orphan.id))
      yield* TestClock.adjust("1 minute")

      yield* tick(submitScheduled)

      assert.isEmpty(yield* history(former, orphan.id))
      assert.containsSubset((yield* list(former)).find((item) => item.id === orphan.id)!, {
        paused: true,
        skipReason: "Owner unavailable"
      })
    })))

  it.effect("skips a schedule pinned to an older installation revision", () =>
    inRuntime(Effect.gen(function*() {
      const { db, app, account } = yield* notes()
      const pinned = yield* create(account, everyMinute(app))

      yield* db.update(installations).set({ revision: 2 }).where(eq(installations.id, app))
      yield* TestClock.adjust("1 minute")

      yield* tick(submitScheduled)
      assert.isEmpty(yield* history(account, pinned.id))
    })))

  describe("periodic jobs", () => {
    it.effect("refuses a periodic job declared with required input", () =>
      Effect.sync(() => {
        assert.throws(() =>
          make({ ...periodic, input: Schema.Struct({ required: Schema.String }), output: Schema.Boolean })
        )
      }))

    it.effect("refuses an owner submission of a periodic job", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account } = yield* notes([periodic])

        yield* submit(app, account, { job: periodic.name, version: 1, input: {}, key: randomUUID() }).pipe(
          expectFailure({ _tag: "JobError", reason: "Denied" })
        )
      })))

    it.effect("refuses an owner schedule of a periodic job", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account } = yield* notes([periodic])
        const scheduled = yield* create(account, everyMinute(app))
        const invalid = { ...everyMinute(app), job: periodic.name, input: {} }

        yield* create(account, invalid).pipe(expectFailure({ _tag: "ScheduleError", reason: "Invalid" }))
        yield* revise(account, scheduled.id, scheduled.revision, invalid).pipe(
          expectFailure({ _tag: "ScheduleError", reason: "Invalid" })
        )
      })))

    it.effect("pauses an owner schedule of a periodic job stored before the rule without running it", () =>
      inRuntime(Effect.gen(function*() {
        const { db, app, account } = yield* notes([periodic])
        const now = yield* Clock.currentTimeMillis
        const [legacy] = yield* db.insert(schedules).values({
          app,
          job: periodic.name,
          input: {},
          rule: { kind: "interval", everyMs: 60000 },
          id: randomUUID(),
          owner: account,
          installationRevision: 1,
          misfire: "catch_up_once",
          catchUpLimit: 10,
          allowOverlap: false,
          nextAt: now
        }).returning()

        // The dispatch callback fails with unknown, so expectFailure cannot type a pattern for trigger.
        assert.include(yield* Effect.flip(trigger(account, legacy.id, randomUUID(), submitScheduled)), {
          _tag: "ScheduleError",
          reason: "Invalid"
        })
        yield* tick(submitScheduled, [])

        assert.isEmpty(yield* history(account, legacy.id))
        assert.containsSubset((yield* list(account)).find((row) => row.id === legacy.id), {
          paused: true,
          nextAt: now,
          revision: 2
        })
      })))

    it.effect("claims a periodic job once per interval", () =>
      inRuntime(Effect.gen(function*() {
        const { claim, poll } = yield* notes([periodic])
        const first = yield* claim
        if (!first || first === true) return assert.fail("Expected periodic assignment")
        assert.strictEqual(first.job, periodic.name)

        assert.strictEqual(yield* poll({ _tag: "Complete", id: first.id, generation: 1, output: true }), true)
        assert.isNull(yield* claim)
        yield* TestClock.adjust("1 minute")

        const next = yield* claim
        if (!next || next === true) return assert.fail("Expected the next interval")
        assert.notStrictEqual(first.id, next.id)
      })))

    it.effect("allows a granted optional capability and refuses an ungranted one", () =>
      inRuntime(Effect.gen(function*() {
        const { claim, poll } = yield* notes([periodic])
        const first = yield* claim
        if (!first || first === true) return assert.fail("Expected periodic assignment")
        const use = {
          _tag: "Service" as const,
          capability: "notifications.send" as const,
          resource: "summary.ready",
          payload: {},
          id: first.id,
          generation: first.generation
        }

        assert.strictEqual(yield* poll(use), true)
        yield* poll({ ...use, capability: "telegram.commands", resource: "link", payload: null }).pipe(
          expectFailure({ _tag: "JobError", reason: "Denied" })
        )
      })))

    it.effect("does not reissue an interval after a new recovery generation", () =>
      inRuntime(Effect.gen(function*() {
        const { db, app, claim, poll } = yield* notes([periodic])
        const first = yield* claim
        if (!first || first === true) return assert.fail("Expected periodic assignment")
        yield* poll({ _tag: "Complete", id: first.id, generation: first.generation, output: true })

        yield* db.update(installations).set({ restoreGeneration: first.restoreGeneration + 1 }).where(
          eq(installations.id, app)
        )

        assert.isNull(yield* claim)
        yield* TestClock.adjust("1 minute")
        const next = yield* claim
        if (!next || next === true) return assert.fail("Expected the next interval")
      })))
  })

  describe("declared recurring jobs", () => {
    it.effect("schedules a declared job and claims it at its slot", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, claim } = yield* notes([recurring])
        yield* tick(submitScheduled)
        const automatic = (yield* list(account)).find((item) => item.app === app && item.job === recurring.name)!
        assert.isTrue(automatic.declared)

        yield* TestClock.adjust("1 minute")
        yield* tick(submitScheduled)

        const run = yield* claim
        if (!run || run === true) return assert.fail("Expected declared cleanup")
        assert.strictEqual(run.schedule?.scheduledAt, automatic.nextAt)
      })))

    it.effect("pauses a declared schedule when a release drops its job", () =>
      inRuntime(Effect.gen(function*() {
        const { db, app, account, installation } = yield* notes([recurring])
        yield* tick(submitScheduled)
        const { release } = installation
        const jobs = release.manifest.jobs!.filter((job) => job.name !== recurring.name)

        yield* db.update(installations).set({
          digest: randomUUID(),
          release: { ...release, manifest: { ...release.manifest, jobs } }
        }).where(eq(installations.id, app))
        yield* tick(submitScheduled)

        assert.isTrue((yield* list(account)).find((item) => item.app === app && item.job === recurring.name)!.paused)
      })))
  })

  describe("hourly jobs", () => {
    const hourly = make({
      name: "digest.send",
      version: 1,
      timeout: 60000,
      intervalMinutes: 60,
      concurrency: 1,
      attempts: 1,
      input: Schema.Struct({ scheduled: Schema.optionalKey(Schema.Boolean) }),
      output: Schema.Boolean
    })
    // A clock jump of decades hangs this layer, so stay on the first day of the epoch.
    const tenFive = Date.UTC(1970, 0, 1, 10, 5)
    const digest = Effect.gen(function*() {
      const seeded = yield* seedInstallation({
        slug: "digest",
        name: "Digest",
        grants: ["jobs.run"],
        features: ["postgres"],
        manifest: {
          id: "digest",
          description: "Digest",
          resources: [],
          capabilities: { required: ["jobs.run"], optional: [] },
          jobs: [hourly]
        }
      })
      yield* TestClock.setTime(tenFive)
      const { db, installation, token } = seeded
      const claim = db.transaction((tx) =>
        dispatch(token, {
          protocol: 1,
          installation: installation.id,
          worker: randomUUID(),
          release: "1.0.0",
          application: installation.slug,
          operation: { _tag: "Claim", availability: { capacity: 2, observed: 0 } }
        }, allowedTool).pipe(
          asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now: tenFive, apps: [] })
        )
      )

      return { ...seeded, claim }
    })

    it.effect("parks an idle claim until the next hour", () =>
      inRuntime(Effect.gen(function*() {
        const { claim } = yield* digest

        const reply = yield* claim
        if (!reply || reply === true) return assert.fail("Expected a claim reply")

        assert.lengthOf(reply.assignments, 1)
        assert.strictEqual(reply.next, Date.UTC(1970, 0, 1, 11))
      })))

    it.effect("parks a claim outside the worker window until the window opens", () =>
      inRuntime(Effect.gen(function*() {
        const { db, installation, claim } = yield* digest

        // A window opening changes no row, so a claim outside the window parks until it opens.
        yield* db.insert(policies).values({
          app: installation.id,
          state: "active",
          concurrency: 3,
          capacity: 1000,
          startMinute: 720,
          endMinute: 780,
          timezone: "UTC",
          revision: 1
        })

        assert.deepStrictEqual(yield* claim, { assignments: [], next: Date.UTC(1970, 0, 1, 12) })
      })))

    it.effect("wakes parked claims on a grant change but not on a health write", () =>
      inRuntime(Effect.gen(function*() {
        const { db, installation } = yield* digest
        const update = (values: Partial<typeof installations.$inferInsert>) =>
          wakes(db.update(installations).set(values).where(eq(installations.id, installation.id)))

        // A grant change can release a job a parked claim filtered out.
        assert.notInclude(yield* update({ healthy: true }), "worker:" + installation.id)
        assert.include(yield* update({ grants: ["jobs.run", "mcp.tools"] }), "worker:" + installation.id)
      })))
  })
})
