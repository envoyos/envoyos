/**
 * Restoring an installed app to an earlier point: freezing it, reviewing its work and activating the restore.
 */
import { NodeServices } from "@effect/platform-node"
import { assert, describe, layer } from "@effect/vitest"
import { derive } from "@envoyos/applications/ProofKey"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { type RestoreCommand, RestorePlan } from "@envoyos/protocol/AppRestore"
import { ObjectId, ShareId } from "@envoyos/sdk/Identifiers"
import type { Timer } from "@envoyos/sdk/Jobs"
import { shares } from "@envoyos/sharing/Schema"
import { blobs, objects } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { submit } from "@envoyos/workflows/Installed"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import { retry, submitScheduled } from "@envoyos/workflows/Runs"
import { history } from "@envoyos/workflows/Schedules"
import { tick } from "@envoyos/workflows/scheduling/Tick"
import { eq } from "drizzle-orm"
import { Clock, Effect, Redacted, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { restore } from "../../src/modules/system/Restore.ts"
import { jobs } from "../../src/modules/workflows/Jobs.ts"
import { noVault } from "../fixtures/Installation.ts"
import { documentRequest, installedWorker, seedNotes } from "../fixtures/InstalledWorker.ts"
import { inRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

// poll is generic over its failure, so expectFailure cannot type its pattern here.
const conflict = { _tag: "JobError", reason: "Conflict" }

/**
 * A Notes app with work in every state a restore must handle: a delivered reminder, a finished and a never-claimed
 * outbox intent, a journaled run inside an external step, six live timers, a cancelled one and a share. Nothing is
 * frozen yet.
 */
const restorable = Effect.gen(function*() {
  const seeded = yield* seedNotes()
  const { db, installation } = seeded
  const worker = yield* installedWorker(installation, seeded.token)
  const app = installation.id
  const account = seeded.actor.id
  const request = documentRequest()
  const now = yield* Clock.currentTimeMillis
  const reminder = (key: string, offset: number): typeof Timer.Type => ({
    ...request,
    key,
    rule: { kind: "once", at: now + offset },
    expiresAfterMs: 60000,
    misfire: "catch_up_once"
  })
  const timers = {
    sent: reminder("sent", 1000),
    edited: reminder("edited", 10000),
    missing: reminder("missing", 10000),
    overdue: reminder("overdue", 2000),
    preserved: reminder("preserved", 60000),
    future: reminder("future", 4000)
  }
  for (
    const timer of [...Object.values(timers).filter((timer) => timer !== timers.future), reminder("orphan", 10000)]
  ) {
    yield* jobs(app, account, request.job, { _tag: "Register", timer })
  }
  yield* jobs(app, account, request.job, { _tag: "Replace", timer: reminder("edited", 30000), revision: 1 })
  // A timer the app cancelled stays deleted even when the restore point still lists it.
  yield* jobs(app, account, request.job, { _tag: "Register", timer: reminder("cleanup", 30000) })
  yield* jobs(app, account, "cleanup", { _tag: "CancelTimer", key: "cleanup", revision: 1 })

  yield* TestClock.adjust("1 second")
  yield* tick(submitScheduled)
  const delivered = yield* worker.claim
  if (!delivered || delivered === true || !delivered.schedule) return yield* Effect.die("Expected reminder")
  yield* worker.poll({ _tag: "Complete", id: delivered.id, generation: delivered.generation, output: { id: "sent" } })

  const intent = (job = "document.export") => ({
    owner: account,
    installation: app,
    revision: 1,
    id: randomUUID(),
    request: { ...request, job, key: randomUUID() }
  })
  const done = intent()
  const completed = yield* submit(app, account, done.request)
  assert.containsSubset(yield* worker.claim, { id: completed.id })
  yield* worker.poll({ _tag: "Complete", id: completed.id, generation: 1, output: { id: "exported" } })

  const journaled = yield* submit(app, account, { ...request, key: randomUUID() })
  assert.containsSubset(yield* worker.claim, { id: journaled.id, restoreGeneration: 1 })
  const late = { id: journaled.id, generation: 1 }
  const begin = { _tag: "Begin", name: "send", mode: "external", digest: "a".repeat(64) } as const
  assert.strictEqual((yield* worker.post({ _tag: "Journal", ...late, action: begin })).status, 200)
  const neverClaimed = intent()
  const queued = yield* submit(app, account, neverClaimed.request)

  const operator = Effect.fnUntraced(function*(input: typeof RestoreCommand.Type, fresh = true) {
    const at = yield* Clock.currentTimeMillis
    return yield* restore(
      (work) => db.transaction((tx) => inRequest(tx, { kind: "owner", id: account, fresh }, { now: at })(work)),
      input
    ).pipe(Effect.provide([NodeServices.layer, noVault]))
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
  const target = {
    receipt,
    digest: before.digest,
    credential: sha256Base64Url(token),
    proofKey: Redacted.value(derive(Redacted.make(token)))
  }
  const freeze = { ...target, action: "freezeRestore" as const }

  const link = ShareId.make(randomUUID())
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

  return {
    ...seeded,
    worker,
    app,
    account,
    request,
    now,
    reminder,
    timers,
    delivered,
    intent,
    done,
    completed,
    journaled,
    late,
    neverClaimed,
    queued,
    operator,
    before,
    receipt,
    token,
    target,
    freeze,
    link
  }
})

// The app frozen for restore, two seconds later, with a worker that holds the rotated credential.
const frozen = Effect.gen(function*() {
  const context = yield* restorable
  yield* context.operator(context.freeze)
  const restored = yield* installedWorker(context.installation, context.token)
  yield* TestClock.adjust("2 seconds")

  return { ...context, restored }
})

// The frozen app's restore plan. One timer's file is gone, since its storage location is no longer configured.
const reviewed = Effect.gen(function*() {
  const context = yield* frozen
  const { db, app, account, now, intent, done, neverClaimed, timers, reminder, operator, target } = context
  const file = ObjectId.make(randomUUID())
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
  const intents = [done, neverClaimed, pending, intent("document.restricted"), { ...intent(), revision: 0 }]
  const { sent, edited, overdue, preserved, future, missing } = timers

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

  return { ...context, pending, plan }
})

// The restore activated from its plan.
const activated = Effect.gen(function*() {
  const context = yield* reviewed
  const { operator, target, receipt, plan } = context
  const activate = {
    ...target,
    action: "activateRestore" as const,
    receipt: { ...receipt, suppressed: plan.acknowledged.length, quarantined: plan.quarantined },
    timers: plan.timers,
    blocked: plan.blocked,
    stopped: false
  }
  const result = yield* operator(activate)

  return { ...context, activate, result }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed restore", (it) => {
  describe("freeze", () => {
    it.effect("requires a fresh sign-in", () =>
      inRuntime(Effect.gen(function*() {
        const { operator, freeze } = yield* restorable

        yield* operator(freeze, false).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
      })))

    it.effect("accepts a repeated freeze for the same ticket and refuses another ticket", () =>
      inRuntime(Effect.gen(function*() {
        const { operator, freeze, receipt } = yield* restorable

        yield* operator(freeze)
        yield* operator(freeze)

        yield* operator({ ...freeze, receipt: { ...receipt, ticket: randomUUID() } }).pipe(
          expectFailure({ _tag: "Conflict" })
        )
      })))

    it.effect("refuses the app's previous credential", () =>
      inRuntime(Effect.gen(function*() {
        const { operator, freeze, worker } = yield* restorable

        yield* operator(freeze)

        assert.strictEqual((yield* worker.post({ _tag: "Claim" })).status, 401)
      })))

    it.effect("answers the new credential as unavailable until the restore activates", () =>
      inRuntime(Effect.gen(function*() {
        const { restored, late, account, request } = yield* frozen

        assert.strictEqual((yield* restored.post({ _tag: "Claim" })).status, 503)
        assert.strictEqual((yield* restored.post({ _tag: "Renew", ...late })).status, 503)
        assert.strictEqual(
          (yield* restored.post({
            _tag: "Deliver",
            revision: 1,
            owner: account,
            request: { ...request, job: "document.export" }
          })).status,
          503
        )
      })))

    it.effect("runs none of the app's timers", () =>
      inRuntime(Effect.gen(function*() {
        yield* frozen

        // Earlier cases leave only frozen apps behind, so nothing else in this file is due either.
        assert.strictEqual((yield* tick(submitScheduled))._tag, "Idle")
      })))

    it.effect("refuses new submissions and timers", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, request, timers } = yield* frozen

        yield* submit(app, account, { ...request, key: randomUUID() }).pipe(
          expectFailure({ _tag: "JobError", reason: "Denied" })
        )
        yield* jobs(app, account, request.job, { _tag: "Register", timer: timers.future }).pipe(
          expectFailure({ _tag: "ServiceError", reason: "Denied" })
        )
      })))

    it.effect("holds a run inside an external step for the owner and cancels a queued run", () =>
      inRuntime(Effect.gen(function*() {
        const { account, journaled, queued } = yield* frozen

        assert.containsSubset(yield* inspectJournal(account, journaled.id), {
          status: "reconciling",
          canResume: false
        })
        assert.containsSubset(yield* inspectJournal(account, queued.id), { status: "cancelled" })
      })))
  })

  it.effect("plans to suppress finished intents, keep pending ones and block timers whose files are gone", () =>
    inRuntime(Effect.gen(function*() {
      const { plan, done, completed, pending, timers } = yield* reviewed

      assert.deepStrictEqual(plan.acknowledged, [{ id: done.id, run: completed.id }])
      assert.deepStrictEqual(plan.pending, [pending.id])
      assert.deepStrictEqual(plan.blocked, [timers.missing.key])
      assert.strictEqual(plan.quarantined, 3)
    })))

  describe("activation", () => {
    it.effect("reports what it did and returns the same report when repeated", () =>
      inRuntime(Effect.gen(function*() {
        const { operator, activate, result } = yield* activated

        assert.containsSubset(result, {
          stage: "complete",
          scheduled: 2,
          removed: 1,
          uncertain: 1,
          suppressed: 1,
          quarantined: 6
        })
        assert.deepStrictEqual(yield* operator(activate), result)
      })))

    it.effect("keeps the grants and starts the next restore generation", () =>
      inRuntime(Effect.gen(function*() {
        const { db, app, before } = yield* activated

        const [after] = yield* db.select().from(installations).where(eq(installations.id, app))

        assert.deepStrictEqual(after.grants, before.grants)
        assert.strictEqual(after.restoreGeneration, 2)
      })))

    it.effect("withdraws shares made before the restore point", () =>
      inRuntime(Effect.gen(function*() {
        const { db, link } = yield* activated

        const [withdrawn] = yield* db.select().from(shares).where(eq(shares.id, link))

        assert.isNotNull(withdrawn.revokedAt)
        assert.isNull(withdrawn.snapshot)
      })))

    it.effect("refuses work from the previous restore generation", () =>
      inRuntime(Effect.gen(function*() {
        const { restored, late } = yield* activated

        assert.containsSubset(
          yield* Effect.flip(restored.poll({ _tag: "Complete", ...late, output: { id: "late" } })),
          conflict
        )
        assert.containsSubset(
          yield* Effect.flip(
            restored.poll({
              _tag: "Service",
              ...late,
              capability: "notifications.send",
              resource: "notice",
              payload: {}
            })
          ),
          conflict
        )
      })))

    it.effect("refuses to retry a run the restore cancelled", () =>
      inRuntime(Effect.gen(function*() {
        const { queued } = yield* activated

        yield* retry(queued.id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
      })))

    it.effect("lets the owner cancel a held external step but not retry it", () =>
      inRuntime(Effect.gen(function*() {
        const { account, journaled } = yield* activated

        yield* resolveJournal(account, journaled.id, 1, "retry").pipe(
          expectFailure({ _tag: "JobError", reason: "Denied" })
        )
        yield* resolveJournal(account, journaled.id, 1, "cancel")
      })))

    it.effect("restores each timer according to its state at the restore point", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, now } = yield* activated
        const read = (key: string) => jobs(app, account, key, { _tag: "InspectTimer", key })

        assert.containsSubset(yield* read("edited"), { paused: true, nextAt: now + 30000 })
        assert.containsSubset(yield* read("missing"), { paused: true, skipReason: "Review after restore" })
        assert.containsSubset(yield* read("orphan"), { deleted: true })
        assert.containsSubset(yield* read("cleanup"), { deleted: true })
        assert.containsSubset(yield* read("overdue"), { nextAt: null, skipReason: "Missed during restore" })
        assert.containsSubset(yield* read("preserved"), { nextAt: now + 60000 })
      })))

    it.effect("fires a restored timer in the new generation and not one delivered before the restore", () =>
      inRuntime(Effect.gen(function*() {
        const { account, now, restored, delivered } = yield* activated

        yield* TestClock.adjust("1 second")
        yield* tick(submitScheduled)

        const active = yield* restored.claim
        if (!active || active === true) return assert.fail("Expected fresh reminder")
        assert.strictEqual(active.restoreGeneration, 2)
        assert.strictEqual(active.schedule?.scheduledAt, now + 4000)
        assert.lengthOf(yield* history(account, delivered.schedule!.id), 1)
      })))
  })
})
