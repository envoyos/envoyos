import { assert } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { Credentials } from "@envoyos/identity/Credentials"
import { allowedTool } from "@envoyos/mcp/Installed"
import { clients } from "@envoyos/mcp/Schema"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { Batch, Command, make } from "@envoyos/sdk/Jobs"
import { Snapshot, WidgetInput } from "@envoyos/sdk/Widgets"
import type { StorageProvider } from "@envoyos/storage/provider/StorageProvider"
import type { StorageConfig } from "@envoyos/storage/StorageConfig"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Approvals from "@envoyos/workflows/Approvals"
import { cancel, inspect, inspectIn, submit } from "@envoyos/workflows/Installed"
import { dispatch, exchange } from "@envoyos/workflows/Leases"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { change as revise, create, history, list, trigger } from "@envoyos/workflows/Schedules"
import { schedules } from "@envoyos/workflows/scheduling/Schema"
import { tick } from "@envoyos/workflows/scheduling/Tick"
import { approvals, policies } from "@envoyos/workflows/Schema"
import { change, inspect as workerStatus } from "@envoyos/workflows/WorkerPolicies"
import { eq } from "drizzle-orm"
import { Clock, Deferred, Effect, Fiber, FileSystem, Layer, Schema, type Scope } from "effect"
import { FetchHttpClient, type HttpClient, HttpRouter } from "effect/http"
import type { ChildProcessSpawner } from "effect/process"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import type { IntelligenceSettings } from "../../src/config/IntelligenceSettings.ts"
import type { ProcessingSettings } from "../../src/config/ProcessingSettings.ts"
import { alphaItems } from "../../src/modules/fixtures/Schema.ts"
import { widgetResult } from "../../src/modules/system/Widgets.ts"
import { workerRoutes } from "../../src/modules/workflows/Installed.ts"
import { asRequest } from "../fixtures/Request.ts"
import type { Configs } from "../fixtures/ServerServices.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { exerciseJournal } from "./InstalledJournal.ts"
import { exerciseRestore, exerciseTimers } from "./InstalledTimers.ts"

const exercise = Effect.fnUntraced(function*(account: OwnerId) {
  const db = yield* Database
  const app = InstallationId.make(randomUUID())
  let token: string = randomUUID()
  const contract = make({
    name: "document.create",
    version: 1,
    timeout: 300000,
    attempts: 2,
    capabilities: ["notifications.send", "jobs.run"],
    concurrency: 1,
    input: Schema.Struct({ title: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })
  const grants = ["jobs.run", "mcp.tools", "notifications.send", "events.publish", "storage.objects.read"]

  yield* db.insert(installations).values({
    id: app,
    slug: "notes",
    origin: "https://notes.example.org",
    publisher: "test",
    digest: randomUUID(),
    credential: sha256Base64Url(token),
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
        id: "notes",
        name: "Notes",
        description: "Notes",
        version: "1.0.0",
        format: 1,
        capabilities: { required: grants, optional: ["telegram.commands"] },
        desktop: {
          widgets: [{
            id: "goal",
            name: "Daily goal",
            path: "/today",
            kind: "live",
            layout: [{ id: "done", kind: "checkbox", action: "complete" }],
            actions: [{ id: "complete", job: "document.complete", label: "Complete" }]
          }]
        },
        jobs: [
          make({
            name: "document.complete",
            version: 1,
            timeout: 10000,
            attempts: 1,
            concurrency: 1,
            input: WidgetInput,
            output: Snapshot
          }),
          contract,
          { ...contract, name: "document.export", outbox: true },
          { ...contract, name: "document.restricted", outbox: true, capabilities: ["telegram.commands"] },
          { ...contract, name: "document.tool", timeout: 3600000, capabilities: ["mcp.tools"] }
        ],
        tools: [{ name: "create", job: "document.tool", description: "Create", risk: "write" }]
      }
    }
  })

  const worker = randomUUID()
  // Leases come back in wire form, so the test decodes each operation the way a worker request would be.
  const poll = Effect.fnUntraced(function*(wire: typeof Command.Encoded["operation"], secret = token) {
    const operation = yield* Schema.decodeUnknownEffect(Command.fields.operation)(wire).pipe(Effect.orDie)
    const now = yield* Clock.currentTimeMillis
    return yield* db.transaction((tx) =>
      exchange(secret, {
        protocol: 1,
        installation: app,
        worker,
        release: "1.0.0",
        application: "notes",
        operation
      }, allowedTool).pipe(asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now, apps: [] }))
    )
  })
  const claim = poll({ _tag: "Claim" })
  const key = randomUUID()
  const goal = (action: string, revision = 1) =>
    db.transaction((tx) =>
      widgetResult({
        installation: app,
        revision,
        key,
        input: { widget: "goal", settings: {}, action: { id: action, value: true } }
      }).pipe(asRequest({
        tx,
        actor: { id: account, kind: "owner", fresh: true },
        origin: "local",
        traceId: randomUUID(),
        now: 1,
        apps: []
      }))
    )
  yield* goal("document.create").pipe(expectFailure({ _tag: "Missing" }))
  yield* goal("complete", 2).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  assert.isNull(yield* goal("complete"))
  assert.isNull(yield* goal("complete"))
  const widgetJob = yield* claim
  if (!widgetJob || widgetJob === true) return assert.fail("Expected a widget action")
  assert.strictEqual(widgetJob.job, "document.complete")
  const output = { values: { done: true } }
  yield* poll({ _tag: "Complete", id: widgetJob.id, generation: widgetJob.generation, output })
  assert.deepStrictEqual(yield* goal("complete"), output)

  const request = { job: contract.name, version: 1, input: { title: "First" }, key: randomUUID() }
  const row = yield* submit(app, account, request).pipe(Effect.withSpan("Notes.create"))

  yield* poll({ _tag: "Claim" }, randomUUID()).pipe(expectFailure({ _tag: "Unauthorized" }))
  yield* submit(app, account, { ...request, input: { title: 0 } }).pipe(
    expectFailure({ _tag: "JobError", reason: "Invalid" })
  )
  yield* submit(app, account, { ...request, input: { title: "Different" } }).pipe(
    expectFailure({ _tag: "JobError", reason: "Conflict" })
  )

  const policy = {
    capacity: 2,
    state: "paused" as const,
    revision: 0,
    startMinute: 0,
    endMinute: 1440,
    concurrency: 2,
    timezone: "UTC"
  }
  // The service applies the protocol bounds, so a caller that skips HTTP validation cannot store a zero limit.
  yield* change(account, app, { ...policy, concurrency: 0 }).pipe(
    expectFailure({ _tag: "JobError", reason: "Invalid" })
  )
  yield* change(account, app, policy)
  const status = Effect.map(workerStatus(), (rows) => rows.find((item) => item.app === app)?.dispatch)
  assert.containsSubset(yield* status, { reason: "paused", queued: 1, active: 0 })
  assert.isNull(yield* claim)
  yield* change(account, app, { ...policy, state: "active", revision: 1 })

  // Lose the worker after the commit. A retry with the same operation ID must not insert another record.
  const apply = Effect.fnUntraced(function*() {
    const assignment = yield* claim
    if (!assignment || assignment === true) return assert.fail("Expected an assignment")

    assert.isNotNull(row.originatingSpan)
    assert.strictEqual(assignment.traceId + ":" + assignment.parentSpanId, row.originatingSpan)
    return yield* db.insert(alphaItems).values({ id: assignment.id, message: "First" }).onConflictDoNothing()
      .returning()
  })
  const committed = yield* Deferred.make<void>()
  const interrupted = yield* Effect.forkChild(
    apply().pipe(Effect.andThen(Deferred.succeed(committed, undefined)), Effect.andThen(Effect.never))
  )
  yield* Deferred.await(committed)
  yield* Fiber.interrupt(interrupted)
  const service = {
    _tag: "Service" as const,
    capability: "notifications.send" as const,
    resource: "summary.ready",
    payload: {},
    id: row.id,
    generation: 1
  }
  assert.strictEqual(yield* poll(service), true)
  yield* poll({ ...service, capability: "events.publish" }).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))

  const routes = workerRoutes({ domain: "example.org", suffix: "" }).pipe(
    Layer.provideMerge(Credentials.optionalLayer.pipe(Layer.provide([FileSystem.layerNoop({}), FetchHttpClient.layer])))
  )
  const api = HttpRouter.toWebHandler(routes, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => api.dispose()))

  const context = yield* Effect.context<
    | Database
    | StorageProvider
    | ChildProcessSpawner.ChildProcessSpawner
    | HttpClient.HttpClient
    | Configs
    | IntelligenceSettings
    | ProcessingSettings
    | StorageConfig
  >()
  const post = (operation: typeof Command.Encoded["operation"]) =>
    Effect.promise(() =>
      api.handler(
        new Request("https://api.example.org/installed/worker", {
          method: "POST",
          headers: { host: "api.example.org", authorization: "Bearer " + token, "content-type": "application/json" },
          body: JSON.stringify({
            protocol: 1,
            installation: app,
            worker,
            release: "1.0.0",
            application: "notes",
            operation
          })
        }),
        context
      )
    )

  const alert = { category: service.resource, title: "Summary", summary: "Ready", urgency: "normal", dedupe: "summary" }

  assert.strictEqual((yield* post(service)).status, 403)
  assert.strictEqual((yield* post({ ...service, payload: alert })).status, 403)
  assert.strictEqual((yield* post({ ...service, generation: 2 })).status, 409)
  assert.strictEqual((yield* post({ _tag: "Renew", id: row.id, generation: 1 })).status, 200)

  yield* TestClock.adjust("46 seconds")
  yield* poll(service).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  yield* recoverInstalled()
  yield* TestClock.adjust("6 seconds")
  assert.lengthOf(yield* apply(), 0)
  yield* poll(service).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  assert.strictEqual(yield* poll({ ...service, generation: 2 }), true)
  const complete = { _tag: "Complete" as const, id: row.id, output: { id: row.id }, generation: 2 }
  yield* poll({ ...complete, generation: 1 }).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  yield* poll({ ...complete, output: { id: 0 } }).pipe(expectFailure({ _tag: "JobError", reason: "Invalid" }))
  assert.strictEqual(yield* poll(complete), true)
  yield* poll({ ...service, generation: 2 }).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  assert.strictEqual((yield* submit(app, account, request)).status, "completed")

  // Output that breaks the job schema fails the run at once instead of retrying after the lease expires.
  const rejected = yield* submit(app, account, { ...request, key: randomUUID() })
  assert.containsSubset(yield* claim, { id: rejected.id })
  assert.strictEqual((yield* post({ ...complete, id: rejected.id, generation: 1, output: { id: 0 } })).status, 422)
  assert.containsSubset(yield* inspect(app, account, rejected.id), { status: "failed", failure: "WorkerFailed" })

  // A batch cannot take two slots for one job. Another eligible job can still fill the second slot.
  const firstDraft = yield* submit(app, account, { ...request, key: randomUUID() })
  const secondDraft = yield* submit(app, account, { ...request, key: randomUUID() })
  const batchRequest = { _tag: "Claim" as const, availability: { capacity: 4, observed: 0 } }
  const takeBatch = Effect.gen(function*() {
    const response = yield* post(batchRequest)
    assert.strictEqual(response.status, 200)

    return yield* Schema.decodeUnknownEffect(Batch)(yield* Effect.promise(() => response.json()))
  })
  const one = yield* takeBatch
  assert.lengthOf(one.assignments, 1)
  assert.containsSubset(yield* status, { active: 1, queued: 1, reason: "capacity" })

  const firstId = one.assignments[0].id
  assert.include([firstDraft.id, secondDraft.id], firstId)
  yield* poll({ ...complete, id: firstId, generation: 1 })

  const exported = yield* submit(app, account, { ...request, job: "document.export", key: randomUUID() })
  const pair = yield* takeBatch
  assert.sameMembers(pair.assignments.map((a) => a.id), [
    exported.id,
    firstId === firstDraft.id ? secondDraft.id : firstDraft.id
  ])
  assert.containsSubset(yield* status, { active: 2, queued: 0, reason: "running" })

  for (const assignment of pair.assignments) {
    yield* poll({ ...complete, id: assignment.id, generation: assignment.generation })
  }
  assert.containsSubset(yield* status, { active: 0, queued: 0, reason: "idle" })

  const scheduled = yield* create(account, {
    app,
    job: request.job,
    input: request.input,
    expiresAfterMs: 60000,
    misfire: "catch_up_once",
    rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 5000 }
  })
  yield* TestClock.adjust("6 seconds")
  yield* Effect.all([tick(submitScheduled, []), tick(submitScheduled, [])], { concurrency: 2 })
  const occurrences = yield* history(account, scheduled.id)
  assert.lengthOf(occurrences, 1)
  const scheduledId = occurrences[0].run
  assert.containsSubset(yield* claim, { id: scheduledId })
  yield* cancel(app, account, scheduledId)
  yield* poll({ ...complete, id: scheduledId, generation: 1 }).pipe(
    expectFailure({ _tag: "JobError", reason: "Conflict" })
  )
  yield* recoverInstalled()
  assert.strictEqual((yield* inspect(app, account, scheduledId)).status, "cancelled")

  yield* exerciseJournal(account, app, request, poll, post)
  yield* exerciseTimers(account, app, request, poll, post)
  yield* exerciseRestore(account, app, request, poll, post, (credential) => {
    token = credential
  })

  const proof = { client: randomUUID(), tool: "notes.create", write: true }
  yield* db.insert(clients).values({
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
  const approve = Effect.fnUntraced(function*() {
    const run = yield* submit(app, account, { ...request, key: randomUUID(), job: "document.tool" }, proof)
    assert.strictEqual(run.status, "waiting_approval")
    assert.isNull(yield* claim)

    const approval = (yield* Approvals.list(account)).find((a) => a.run === run.id)!
    yield* Approvals.decide(approval.id, account, approval.digest, "approve")
    return run
  })

  // The decision window closes 15 minutes after the request. An approved write runs until the run deadline.
  const late = yield* approve()
  yield* TestClock.adjust("14 minutes")
  assert.containsSubset(yield* claim, { id: late.id, generation: 2 })
  for (let step = 0; step < 4; step++) {
    yield* TestClock.adjust("30 seconds")
    assert.strictEqual(yield* poll({ _tag: "Renew", id: late.id, generation: 2 }), true)
  }

  // An open inspection holds no row lock, so the worker's completion commits while it waits.
  const inspected = yield* Deferred.make<void>()
  const released = yield* Deferred.make<void>()
  const inspection = yield* db.transaction((tx) =>
    inspectIn(tx, app, account, late.id).pipe(
      Effect.andThen(Deferred.succeed(inspected, undefined)),
      Effect.andThen(Deferred.await(released))
    )
  ).pipe(Effect.forkChild)

  yield* Deferred.await(inspected)
  assert.strictEqual(yield* poll({ ...complete, id: late.id }), true)
  yield* Deferred.succeed(released, undefined)
  yield* Fiber.join(inspection)
  assert.containsSubset(yield* inspect(app, account, late.id), { status: "completed", output: { id: row.id } })

  // A newer undecided request overrides the earlier approval.
  const superseded = yield* approve()
  yield* db.insert(approvals).values({
    run: superseded.id,
    generation: 2,
    digest: randomUUID(),
    approver: account,
    expires: (yield* Clock.currentTimeMillis) + 900000
  })
  assert.isNull(yield* claim)
  assert.containsSubset(yield* inspect(app, account, superseded.id), { status: "failed", failure: "Denied" })

  const tool = yield* approve()
  assert.containsSubset(yield* claim, { id: tool.id, generation: 2, owner: account, tool: proof })
  yield* db.update(clients).set({ revoked: true }).where(eq(clients.id, proof.client))
  yield* poll({ ...complete, id: tool.id }).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
  yield* cancel(app, account, tool.id)
  yield* recoverInstalled()

  const [{ release }] = yield* db.select({ release: installations.release }).from(installations).where(
    eq(installations.id, app)
  )

  // A release that adds a stricter version keeps the older one for runs already in flight. Each run keeps its own
  // version's retry budget when its lease expires.
  const older = yield* submit(app, account, { ...request, key: randomUUID() })
  assert.containsSubset(yield* claim, { id: older.id, version: 1 })
  yield* db.update(installations).set({
    // A real release change gets a new descriptor digest, which also fences the worker's release cache.
    digest: randomUUID(),
    release: {
      ...release,
      manifest: { ...release.manifest, jobs: [{ ...contract, version: 2, attempts: 1 }, ...release.manifest.jobs!] }
    }
  }).where(eq(installations.id, app))
  yield* TestClock.adjust("46 seconds")
  yield* recoverInstalled()
  assert.containsSubset(yield* inspect(app, account, older.id), { status: "retrying", failure: "LeaseExpired" })
  yield* db.update(installations).set({ digest: randomUUID(), release }).where(eq(installations.id, app))
  yield* cancel(app, account, older.id)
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
  yield* db.update(installations).set({
    digest: randomUUID(),
    release: {
      ...release,
      manifest: {
        ...release.manifest,
        capabilities: { required: grants, optional: ["telegram.commands"] },
        jobs: [...release.manifest.jobs!, periodic]
      }
    }
  }).where(eq(installations.id, app))
  assert.throws(() => make({ ...periodic, input: Schema.Struct({ required: Schema.String }), output: Schema.Boolean }))
  yield* submit(app, account, { job: periodic.name, version: 1, input: {}, key: randomUUID() }).pipe(
    expectFailure({ _tag: "JobError", reason: "Denied" })
  )
  const invalidSchedule = {
    app,
    job: periodic.name,
    input: {},
    rule: { kind: "interval" as const, everyMs: 60000 }
  }
  yield* create(account, invalidSchedule).pipe(expectFailure({ _tag: "ScheduleError", reason: "Invalid" }))
  yield* revise(account, scheduled.id, scheduled.revision, invalidSchedule).pipe(
    expectFailure({ _tag: "ScheduleError", reason: "Invalid" })
  )

  // Simulate a schedule accepted before periodic jobs were excluded from owner schedules.
  const now = yield* Clock.currentTimeMillis
  const [legacy] = yield* db.insert(schedules).values({
    ...invalidSchedule,
    id: randomUUID(),
    owner: account,
    installationRevision: 1,
    misfire: "catch_up_once",
    catchUpLimit: 10,
    allowOverlap: false,
    nextAt: now
  }).returning()
  assert.include(yield* Effect.flip(trigger(account, legacy.id, randomUUID(), submitScheduled)), {
    _tag: "ScheduleError",
    reason: "Invalid"
  })
  yield* tick(submitScheduled, [])
  assert.strictEqual((yield* tick(submitScheduled))._tag, "Idle")
  assert.isEmpty(yield* history(account, legacy.id))
  assert.containsSubset((yield* list(account)).find((row) => row.id === legacy.id), {
    paused: true,
    nextAt: now,
    revision: 2
  })

  const first = yield* claim
  if (!first || first === true) return assert.fail("Expected periodic assignment")
  assert.strictEqual(first.job, periodic.name)
  const use = { ...service, id: first.id, generation: first.generation }
  assert.strictEqual(yield* poll(use), true)
  yield* poll({ ...use, capability: "telegram.commands", resource: "link", payload: null }).pipe(
    expectFailure({ _tag: "JobError", reason: "Denied" })
  )
  assert.strictEqual(yield* poll({ _tag: "Complete", id: first.id, generation: first.generation, output: true }), true)
  // A new recovery generation must not reissue this interval or stall the next claim.
  yield* db.update(installations).set({ restoreGeneration: first.restoreGeneration + 1 }).where(
    eq(installations.id, app)
  )
  assert.isNull(yield* claim)
  yield* TestClock.adjust("1 minute")
  const next = yield* claim
  if (!next || next === true) return assert.fail("Expected the next interval")
  assert.notStrictEqual(first.id, next.id)
  assert.strictEqual(yield* poll({ _tag: "Complete", id: next.id, generation: next.generation, output: true }), true)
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
  const manifest = { ...release.manifest, jobs: [...release.manifest.jobs!, recurring] }
  yield* db.update(installations).set({ digest: randomUUID(), release: { ...release, manifest } }).where(
    eq(installations.id, app)
  )
  yield* tick(submitScheduled)
  const automatic = (yield* list(account)).find((item) => item.job === recurring.name)!
  assert.isTrue(automatic.declared)
  yield* TestClock.adjust("1 minute")
  yield* tick(submitScheduled)
  const cleanupRun = yield* claim
  if (!cleanupRun || cleanupRun === true) return assert.fail("Expected declared cleanup")
  assert.strictEqual(cleanupRun.schedule?.scheduledAt, automatic.nextAt)
  yield* poll({ _tag: "Complete", id: cleanupRun.id, generation: cleanupRun.generation, output: true })
  yield* db.update(installations).set({ digest: randomUUID(), release }).where(eq(installations.id, app))
  yield* tick(submitScheduled)
  assert.isTrue((yield* list(account)).find((item) => item.id === automatic.id)!.paused)

  const pending = yield* submit(app, account, { ...request, key: randomUUID() })
  // The original actor is no longer present when the scheduler wakes.
  const former = OwnerId.make(randomUUID())
  const orphan = yield* create(account, {
    app,
    job: request.job,
    input: request.input,
    expiresAfterMs: 60000,
    misfire: "catch_up_once",
    rule: { kind: "interval", everyMs: 60000 }
  })
  yield* db.update(schedules).set({ owner: former }).where(eq(schedules.id, orphan.id))
  yield* TestClock.adjust("1 minute")
  yield* tick(submitScheduled)
  assert.isEmpty(yield* history(former, orphan.id))
  assert.containsSubset((yield* list(former)).find((item) => item.id === orphan.id)!, {
    paused: true,
    skipReason: "Owner unavailable"
  })
  const pinned = yield* create(account, {
    app,
    job: request.job,
    input: request.input,
    expiresAfterMs: 60000,
    misfire: "catch_up_once",
    rule: { kind: "interval", everyMs: 60000 }
  })
  yield* db.update(installations).set({ revision: 2, grants: [] }).where(eq(installations.id, app))
  yield* TestClock.adjust("1 minute")
  assert.strictEqual((yield* tick(submitScheduled))._tag, "Idle")
  assert.isEmpty(yield* history(account, pinned.id))
  yield* claim.pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
  yield* submit(app, account, request).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
  yield* recoverInstalled()
  assert.strictEqual((yield* db.select().from(alphaItems).where(eq(alphaItems.id, row.id))).length, 1)
  yield* inspect(app, account, pending.id).pipe(expectFailure({ _tag: "JobError", reason: "Denied" }))
})

// Leases keeps its Restoring failure private, so the inferred failure union cannot be named in this export.
export const exerciseWorker: (
  account: OwnerId
) => Effect.Effect<
  void,
  unknown,
  | ChildProcessSpawner.ChildProcessSpawner
  | Configs
  | Database
  | HttpClient.HttpClient
  | IntelligenceSettings
  | ProcessingSettings
  | Scope.Scope
  | StorageConfig
  | StorageProvider
> = exercise

/** An idle claim of an hourly job parks until the next hour, not the next minute. */
export const exerciseHourly = Effect.fnUntraced(function*() {
  const db = yield* Database
  const app = InstallationId.make(randomUUID())
  const token = randomUUID()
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

  yield* db.insert(installations).values({
    id: app,
    slug: "digest",
    origin: "https://digest.example.org",
    publisher: "test",
    digest: randomUUID(),
    credential: sha256Base64Url(token),
    grants: ["jobs.run"],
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
        id: "digest",
        name: "Digest",
        description: "Digest",
        version: "1.0.0",
        format: 1,
        capabilities: { required: ["jobs.run"], optional: [] },
        jobs: [hourly]
      }
    }
  })

  // A clock jump of decades hangs this layer, so stay on the first day of the epoch.
  const tenFive = Date.UTC(1970, 0, 1, 10, 5)
  yield* TestClock.setTime(tenFive)

  const reply = yield* db.transaction((tx) =>
    dispatch(token, {
      protocol: 1,
      installation: app,
      worker: randomUUID(),
      release: "1.0.0",
      application: "digest",
      operation: { _tag: "Claim", availability: { capacity: 2, observed: 0 } }
    }, allowedTool).pipe(
      asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now: tenFive, apps: [] })
    )
  )
  if (!reply || reply === true) return assert.fail("Expected a claim reply")

  assert.lengthOf(reply.assignments, 1)
  assert.strictEqual(reply.next, Date.UTC(1970, 0, 1, 11))

  // A window opening changes no row, so a claim outside the window parks until it opens.
  yield* db.insert(policies).values({
    app,
    state: "active",
    concurrency: 3,
    capacity: 1000,
    startMinute: 720,
    endMinute: 780,
    timezone: "UTC",
    revision: 1
  })
  const closed = yield* db.transaction((tx) =>
    dispatch(token, {
      protocol: 1,
      installation: app,
      worker: randomUUID(),
      release: "1.0.0",
      application: "digest",
      operation: { _tag: "Claim", availability: { capacity: 2, observed: 0 } }
    }, allowedTool).pipe(
      asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now: tenFive, apps: [] })
    )
  )
  assert.deepStrictEqual(closed, { assignments: [], next: Date.UTC(1970, 0, 1, 12) })

  // A grant change can release a job a parked claim filtered out, so it wakes the installation's claims.
  const update = (values: Partial<typeof installations.$inferInsert>) =>
    wakes(db.update(installations).set(values).where(eq(installations.id, app)))
  assert.notInclude(yield* update({ healthy: true }), "worker:" + app)
  assert.include(yield* update({ grants: ["jobs.run", "mcp.tools"] }), "worker:" + app)
})
