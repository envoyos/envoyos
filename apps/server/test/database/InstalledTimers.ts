import { NodeServices } from "@effect/platform-node"
import { assert } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { type RestoreCommand, RestorePlan } from "@envoyos/protocol/AppRestore"
import type { Assignment, Command, Submission, Timer } from "@envoyos/sdk/Jobs"
import { shares } from "@envoyos/sharing/Schema"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { submit } from "@envoyos/workflows/Installed"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import { recoverInstalled } from "@envoyos/workflows/Leases"
import { retry, submitScheduled } from "@envoyos/workflows/Runs"
import { history, tick, trigger } from "@envoyos/workflows/Schedules"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { restore } from "../../src/modules/system/Restore.ts"
import { jobs } from "../../src/modules/workflows/Jobs.ts"

type Operation = typeof Command.Type["operation"]

export const exerciseTimers = Effect.fnUntraced(function*<E, R, F, S>(
  account: string,
  app: string,
  request: typeof Submission.Type,
  poll: (operation: Operation) => Effect.Effect<typeof Assignment.Type | true | null, E, R>,
  post: (operation: Operation) => Effect.Effect<Response, F, S>
) {
  const claim = poll({ _tag: "Claim" })
  const instant = (yield* Clock.currentTimeMillis) + 10000
  const timer = {
    ...request,
    key: "reminder:note",
    rule: { kind: "once", at: instant },
    expiresAfterMs: 60000,
    misfire: "catch_up_once"
  }
  const unsafe = { ...request, rule: timer.rule }
  yield* Effect.flip(jobs(app, account, request.job, { _tag: "Register", timer: unsafe }))
  const register = jobs(app, account, request.job, { _tag: "Register", timer })
  const created = yield* register
  assert.containsSubset(created, { revision: 1, nextAt: instant })
  assert.deepEqual(yield* register, created)
  yield* Effect.flip(jobs(app, randomUUID(), timer.key, { _tag: "InspectTimer", key: timer.key }))
  const move = jobs(app, account, request.job, {
    _tag: "Replace",
    timer: { ...timer, rule: { kind: "once", at: instant + 10000 } },
    revision: 1
  })
  assert.containsSubset(yield* move, { revision: 2, nextAt: instant + 10000 })
  assert.containsSubset(yield* Effect.flip(move), { reason: "Conflict" })
  yield* TestClock.adjust("11 seconds")
  yield* tick(submitScheduled)
  assert.isNull(yield* claim)
  yield* TestClock.adjust("10 seconds")
  yield* Effect.all([tick(submitScheduled), tick(submitScheduled)], { concurrency: 2 })
  const reminder = yield* claim
  if (!reminder || reminder === true) return assert.fail("Expected one reminder")
  assert.containsSubset(reminder.schedule!, { revision: 2, scheduledAt: instant + 10000 })
  yield* Effect.flip(trigger(account, reminder.schedule!.id, randomUUID(), submitScheduled))
  const cleanup = { ...timer, key: "cleanup", rule: { kind: "interval", everyMs: 60000 } }
  const registered = yield* post({
    _tag: "Service",
    generation: reminder.generation,
    id: reminder.id,
    capability: "jobs.run",
    resource: request.job,
    payload: { _tag: "Register", timer: cleanup }
  })
  assert.strictEqual(registered.status, 200)
  assert.containsSubset(yield* Effect.promise(() => registered.json()), { value: { revision: 1 } })
  const stop = (key: string, revision: number) => jobs(app, account, key, { _tag: "CancelTimer", key, revision })
  yield* stop(timer.key, 2)
  yield* Effect.flip(poll({ _tag: "Renew", id: reminder.id, generation: reminder.generation }))
  yield* Effect.flip(
    poll({ _tag: "Complete", output: { id: "cancelled" }, id: reminder.id, generation: reminder.generation })
  )
  yield* recoverInstalled()
  yield* TestClock.adjust("7 days")
  yield* tick(submitScheduled)
  const active = yield* jobs(app, account, cleanup.key, { _tag: "InspectTimer", key: cleanup.key })
  if (typeof active !== "object" || active === null || !("id" in active)) return assert.fail("Missing cleanup timer")
  const [entry] = yield* history(account, String(active.id))
  assert.strictEqual(entry.scheduledAt, yield* Clock.currentTimeMillis)
  yield* stop(cleanup.key, 1)
  assert.isNull(yield* claim)
  const stale = {
    ...timer,
    key: "expired",
    rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 1000 },
    expiresAfterMs: 1000
  }
  yield* jobs(app, account, request.job, { _tag: "Register", timer: stale })
  yield* TestClock.adjust("3 seconds")
  yield* tick(submitScheduled)
  assert.containsSubset(yield* jobs(app, account, stale.key, { _tag: "InspectTimer", key: stale.key }), {
    skipReason: "Expired",
    nextAt: null
  })
  assert.isNull(yield* claim)
})

export const exerciseRestore = Effect.fnUntraced(function*<E, R, F, S>(
  account: string,
  app: string,
  request: typeof Submission.Type,
  poll: (operation: Operation) => Effect.Effect<typeof Assignment.Type | true | null, E, R>,
  post: (operation: Operation) => Effect.Effect<Response, F, S>,
  rotate: (credential: string) => void
) {
  const db = yield* Database
  const claim = poll({ _tag: "Claim" })
  const now = yield* Clock.currentTimeMillis
  const reminder = (key: string, offset: number): typeof Timer.Type => ({
    ...request,
    key,
    rule: { kind: "once", at: now + offset },
    expiresAfterMs: 60000,
    misfire: "catch_up_once"
  })
  const read = (key: string) => jobs(app, account, key, { _tag: "InspectTimer", key })
  const sent = reminder("sent", 1000)
  const edited = reminder("edited", 10000)
  const missing = reminder("missing", 10000)
  const overdue = reminder("overdue", 2000)
  const preserved = reminder("preserved", 60000)
  const future = reminder("future", 4000)
  for (const timer of [sent, edited, missing, overdue, preserved, reminder("orphan", 10000)]) {
    yield* jobs(app, account, request.job, { _tag: "Register", timer })
  }

  yield* jobs(app, account, request.job, { _tag: "Replace", timer: reminder("edited", 30000), revision: 1 })
  yield* TestClock.adjust("1 second")
  yield* tick(submitScheduled)
  const delivered = yield* claim
  if (!delivered || delivered === true || !delivered.schedule) return assert.fail("Expected reminder")
  yield* poll({ _tag: "Complete", id: delivered.id, generation: delivered.generation, output: { id: "sent" } })

  const intent = (job = "document.export") => ({
    owner: account,
    installation: app,
    revision: 1,
    id: randomUUID(),
    request: { ...request, job, key: randomUUID() }
  })
  const done = intent()
  const completed = yield* submit(app, account, done.request)
  assert.containsSubset(yield* claim, { id: completed.id })
  yield* poll({ _tag: "Complete", id: completed.id, generation: 1, output: { id: "exported" } })

  const run = yield* submit(app, account, { ...request, key: randomUUID() })
  assert.containsSubset(yield* claim, { id: run.id, restoreGeneration: 1 })
  const late = { id: run.id, generation: 1 }
  const begin = { _tag: "Begin", name: "send", mode: "external", digest: "a".repeat(64) } as const
  assert.strictEqual((yield* post({ _tag: "Journal", ...late, action: begin })).status, 200)
  const neverClaimed = intent()
  const queued = yield* submit(app, account, neverClaimed.request)

  const operator = Effect.fnUntraced(function*(input: typeof RestoreCommand.Type, fresh = true) {
    const at = yield* Clock.currentTimeMillis
    return yield* db.transaction((tx) =>
      restore({
        tx,
        origin: "local",
        apps: [],
        actor: { kind: "owner", id: account, fresh },
        traceId: randomUUID(),
        now: at
      }, input)
    ).pipe(Effect.provide(NodeServices.layer))
  })
  const [before] = yield* db.select().from(installations).where(eq(installations.id, app))
  const receipt = {
    id: app,
    slug: before.slug,
    revision: before.revision,
    point: randomUUID(),
    ticket: randomUUID(),
    at: now,
    generation: before.restoreGeneration,
    candidate: before.restoreGeneration + 1,
    stage: "checking" as const,
    requiredBytes: 100,
    scheduled: 0,
    removed: 0,
    quarantined: 0,
    uncertain: 0,
    suppressed: 0
  }
  const token = randomUUID()
  const target = { receipt, digest: before.digest, credential: sha256Base64Url(token) }
  const freeze = { ...target, action: "freezeRestore" as const }
  yield* Effect.flip(operator(freeze, false))
  const link = randomUUID()
  yield* db.insert(shares).values({
    id: link,
    app,
    resourceId: randomUUID(),
    resourceType: "document",
    resourceName: "note",
    installationRevision: before.revision,
    actions: ["preview"],
    audience: "link",
    version: "before",
    snapshot: "previous revision",
    expiresAt: now + 60000
  })
  yield* operator(freeze)
  yield* operator(freeze)
  yield* Effect.flip(operator({ ...freeze, receipt: { ...receipt, ticket: randomUUID() } }))
  assert.strictEqual((yield* post({ _tag: "Claim" })).status, 401)
  rotate(token)

  yield* TestClock.adjust("2 seconds")
  assert.isFalse(yield* tick(submitScheduled))
  assert.strictEqual((yield* post({ _tag: "Claim" })).status, 503)
  assert.strictEqual((yield* post({ _tag: "Renew", ...late })).status, 503)
  assert.strictEqual(
    (yield* post({
      _tag: "Deliver",
      revision: 1,
      owner: account,
      request: { ...request, job: "document.export" }
    })).status,
    503
  )
  yield* Effect.flip(submit(app, account, { ...request, key: randomUUID() }))
  yield* Effect.flip(jobs(app, account, request.job, { _tag: "Register", timer: future }))
  assert.containsSubset(yield* inspectJournal(account, run.id), { status: "reconciling", canResume: false })
  assert.containsSubset(yield* inspectJournal(account, queued.id), { status: "cancelled" })

  // Metadata survived, but the storage location is no longer configured.
  const file = randomUUID()
  const content = { app, owner: account, createdAt: now, bytes: 1, sha256: "0".repeat(64) }
  yield* db.insert(blobs).values({ ...content, id: file, location: "disconnected", key: file })
  yield* db.insert(objects).values({
    ...content,
    id: file,
    blobId: file,
    rootId: file,
    version: 1,
    name: "note",
    mediaType: "text/plain"
  })
  const pending = intent()
  const restricted = intent("document.restricted")
  const intents = [done, neverClaimed, pending, restricted, { ...intent(), revision: 0 }]
  const plan = yield* Schema.decodeUnknownEffect(RestorePlan)(
    yield* operator({
      ...target,
      action: "reviewRestore",
      intents,
      work: [
        ...intents.map(({ id }) => ({ _tag: "Intent" as const, id, files: [] })),
        ...[sent, edited, overdue, preserved, future, reminder("cleanup", 30000)].map((timer) => ({
          _tag: "Timer" as const,
          timer,
          files: []
        })),
        { _tag: "Timer", timer: missing, files: [file] }
      ]
    })
  )
  assert.deepStrictEqual(plan.acknowledged, [{ id: done.id, run: completed.id }])
  assert.deepStrictEqual(plan.pending, [pending.id])
  assert.deepStrictEqual(plan.blocked, [missing.key])
  assert.strictEqual(plan.quarantined, 3)

  const activate = {
    ...target,
    action: "activateRestore" as const,
    receipt: { ...receipt, suppressed: plan.acknowledged.length, quarantined: plan.quarantined },
    timers: plan.timers,
    blocked: plan.blocked,
    stopped: false
  }
  const result = yield* operator(activate)
  assert.containsSubset(result, {
    stage: "complete",
    scheduled: 2,
    removed: 1,
    uncertain: 1,
    suppressed: 1,
    quarantined: 6
  })
  assert.deepStrictEqual(yield* operator(activate), result)
  const [after] = yield* db.select().from(installations).where(eq(installations.id, app))
  assert.deepStrictEqual(after.grants, before.grants)
  assert.strictEqual(after.restoreGeneration, 2)
  const [withdrawn] = yield* db.select().from(shares).where(eq(shares.id, link))
  assert.isNotNull(withdrawn.revokedAt)
  assert.isNull(withdrawn.snapshot)

  yield* Effect.flip(poll({ _tag: "Complete", ...late, output: { id: "late" } }))
  yield* Effect.flip(
    poll({ _tag: "Service", ...late, capability: "notifications.send", resource: "notice", payload: {} })
  )
  yield* Effect.flip(retry(queued.id, randomUUID()))
  yield* Effect.flip(resolveJournal(account, run.id, 1, "retry"))
  yield* resolveJournal(account, run.id, 1, "cancel")
  assert.containsSubset(yield* read("edited"), { paused: true, nextAt: now + 30000 })
  assert.containsSubset(yield* read("missing"), { paused: true, skipReason: "Review after restore" })
  assert.containsSubset(yield* read("orphan"), { deleted: true })
  assert.containsSubset(yield* read("cleanup"), { deleted: true })
  assert.containsSubset(yield* read("overdue"), { nextAt: null, skipReason: "Missed during restore" })
  assert.containsSubset(yield* read("preserved"), { nextAt: now + 60000 })

  yield* TestClock.adjust("1 second")
  yield* tick(submitScheduled)
  const active = yield* claim
  if (!active || active === true) return assert.fail("Expected fresh reminder")
  assert.strictEqual(active.restoreGeneration, 2)
  assert.strictEqual(active.schedule?.scheduledAt, now + 4000)
  yield* poll({ _tag: "Complete", id: active.id, generation: active.generation, output: { id: "new" } })
  assert.lengthOf(yield* history(account, delivered.schedule.id), 1)
  yield* jobs(app, account, preserved.key, { _tag: "CancelTimer", key: preserved.key, revision: 1 })
  assert.isNull(yield* claim)
})
