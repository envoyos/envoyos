import { NodeHttpServer, NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { RetentionStatus, workspaceMaintenance } from "@envoyos/api/Workspace"
import { history } from "@envoyos/applications/Schema"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database, type Transaction } from "@envoyos/database/Database"
import { databaseReason } from "@envoyos/database/DatabaseError"
import { retentionRuns } from "@envoyos/database/schema/Retention"
import { publish } from "@envoyos/events/Outbox"
import { pruneEvents } from "@envoyos/events/Retention"
import { audit, automations, deliveries, outbox, receipts, rules } from "@envoyos/events/Schema"
import { Credentials } from "@envoyos/identity/Credentials"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { pruneAudit } from "@envoyos/identity/Retention"
import { events as identityAudit, families, sessions } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { defaultRetention, type RetentionPolicy } from "@envoyos/protocol/Retention"
import { Missing } from "@envoyos/sdk/Errors"
import { InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { readUncached } from "@envoyos/settings/Settings"
import { write } from "@envoyos/settings/Writes"
import { eq, sql } from "drizzle-orm"
import { Cause, Clock, ConfigProvider, Effect, Exit, Layer, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { searchEmbedder } from "../../src/modules/ai/SearchEmbedder.ts"
import { sweep } from "../../src/modules/retention/Retention.ts"
import { type Target, targets } from "../../src/modules/retention/Targets.ts"
import { operations } from "../../src/modules/workspace/http.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { asRequest } from "../fixtures/Request.ts"
import { serverServices } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const day = 86400000
const actor = OwnerId.make(randomUUID())
const local = ReadCache.layer.pipe(
  Layer.provide([NodeServices.layer, ConfigProvider.layer(ConfigProvider.fromUnknown({}))])
)
const ownerCall = (tx: Transaction, now: number) => ({
  tx,
  actor: { id: actor, kind: "owner" as const, fresh: true },
  apps: [],
  now,
  traceId: randomUUID(),
  origin: "local"
})

// Cases change the owner's retention policy, so each one starts from the defaults.
const start = Effect.gen(function*() {
  const db = yield* Database
  yield* db.insert(owner).values({ id: actor }).onConflictDoNothing()
  yield* setPolicy({})
})

const setPolicy = Effect.fnUntraced(function*(change: Partial<RetentionPolicy>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  yield* db.transaction((tx) =>
    Effect.gen(function*() {
      const call = ownerCall(tx, now)
      const current = yield* readUncached("system", "", "retention").pipe(asRequest(call))

      yield* write("system", "", "retention", {
        scope: "owner",
        revision: current.revision,
        value: { ...defaultRetention, ...change }
      }).pipe(asRequest(call))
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
  const [run] = yield* db.insert(automations).values({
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

// Event times and the audit floor come from the database's clock, so each case starts the test clock at the live clock.
// It moves before the runtime layer starts, so the pool's own timers never jump.
layer(Postgres.layer, { timeout: "120 seconds" })("Retention", (it) => {
  it.effect("prunes completed events older than the activity window", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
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

  it.effect("keeps events with an unsettled delivery or a running automation", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const pending = yield* completedEvent
        yield* db.update(deliveries).set({ state: "pending" }).where(eq(deliveries.event, pending))
        const undecided = yield* completedEvent
        yield* db.update(deliveries).set({ state: "unknown" }).where(eq(deliveries.event, undecided))
        // A dead letter the owner never retried stops keeping its event once the window passes.
        const failed = yield* completedEvent
        yield* db.update(deliveries).set({ state: "failed" }).where(eq(deliveries.event, failed))
        const automated = yield* completedEvent
        const run = yield* automation(automated, "running")

        yield* TestClock.adjust("91 days")
        yield* sweep(targets)

        assert.isTrue(yield* exists(pending))
        assert.isTrue(yield* exists(undecided))
        assert.isFalse(yield* exists(failed))
        assert.isTrue(yield* exists(automated))

        // A finished run follows the runs window, and its event goes on the pass after it.
        yield* db.update(automations).set({ state: "completed" }).where(eq(automations.id, run))
        yield* sweep(targets)
        yield* sweep(targets)

        assert.isEmpty(yield* db.select().from(automations).where(eq(automations.id, run)))
        assert.isFalse(yield* exists(automated))
        assert.isTrue(yield* exists(pending))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("keeps a failing target from stopping the others", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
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
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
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
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes audit records only past the floor", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const at = { old: now - 400 * day, recent: now - 200 * day }
        const trace = randomUUID()
        const installation = Schema.decodeUnknownSync(InstallationId)(randomUUID())

        for (const time of [at.old, at.recent]) {
          yield* db.insert(identityAudit).values({
            actor,
            action: "retention.test",
            target: trace,
            decision: "allow",
            at: time,
            trace
          })
          yield* db.insert(history).values({
            installation,
            at: time,
            actor,
            action: "plan",
            target: trace,
            reason: "Retention test",
            outcome: "allow",
            requestId: trace,
            previousRevision: 0,
            revision: 1,
            digest: trace,
            grants: []
          })
          yield* db.insert(audit).values({ subscriber: "live", actor, reason: trace, action: "retry", at: time })
        }
        yield* setPolicy({ audit: 365 })

        yield* sweep(targets)

        const kept = [
          ...yield* db.select({ at: identityAudit.at }).from(identityAudit).where(eq(identityAudit.target, trace)),
          ...yield* db.select({ at: history.at }).from(history).where(eq(history.installation, installation)),
          ...yield* db.select({ at: audit.at }).from(audit).where(eq(audit.reason, trace))
        ]
        assert.deepStrictEqual(kept.map((row) => row.at), [at.recent, at.recent, at.recent])

        yield* setPolicy({ audit: null })
        assert.notInclude((yield* sweep(targets)).map((outcome) => outcome.target), "audit")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("prunes anonymous denies after 30 days and keeps every other decision", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const { runtime } = yield* Postgres

      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const now = yield* Clock.currentTimeMillis
        const target = randomUUID()
        const row = (trace: string, actor: string, decision: string, age: number) => ({
          actor,
          action: "begin",
          target,
          decision,
          at: now - age * day,
          trace
        })

        yield* db.insert(identityAudit).values([
          row("old anonymous deny", "anonymous", "deny", 31),
          row("recent anonymous deny", "anonymous", "deny", 29),
          row("old anonymous allow", "anonymous", "allow", 31),
          row("old owner deny", randomUUID(), "deny", 31)
        ])
        yield* sweep(targets)

        const kept = yield* db.select({ trace: identityAudit.trace }).from(identityAudit).where(
          eq(identityAudit.target, target)
        )
        assert.sameMembers(kept.map((row) => row.trace), [
          "recent anonymous deny",
          "old anonymous allow",
          "old owner deny"
        ])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("refuses an audit cut inside 365 days", () =>
    Effect.gen(function*() {
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* start
        const db = yield* Database
        const before = (yield* Clock.currentTimeMillis) - 30 * day

        const refused = yield* Effect.flip(db.execute(sql`select core.prune_audit(${before}, 10)`))
        assert.strictEqual(databaseReason(refused), "ConstraintError")
        assert.include(String(refused.cause), "kept for at least 365 days")

        const exit = yield* Effect.exit(pruneAudit(before, 10))
        assert.isTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("changes the policy with the current revision and refuses a stale one", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))
      const now = yield* Clock.currentTimeMillis
      const maintenance = operations([])
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(workspaceMaintenance)).pipe(
          Layer.provide(maintenance.layer),
          Layer.provide([ownerSession([]), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(
        Layer.provide(searchEmbedder),
        Layer.provide(serverServices),
        Layer.provide([
          local,
          Credentials.optionalLayer.pipe(Layer.provide([NodeServices.layer, FetchHttpClient.layer]))
        ]),
        Layer.provideMerge(NodeHttpServer.layerTest),
        Layer.provideMerge(runtime)
      )

      yield* Effect.gen(function*() {
        const db = yield* Database
        const client = yield* HttpClient.HttpClient
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        yield* db.insert(owner).values({ id: actor }).onConflictDoNothing()

        const signIn = Effect.fnUntraced(function*(verified: number) {
          const token = randomUUID()
          const [family] = yield* db.insert(families).values({
            subject: actor,
            digest: randomUUID(),
            kind: "owner",
            verified,
            expires: now + 600000
          }).returning()
          yield* db.insert(sessions).values({ host, app: "system", digest: sha256Base64Url(token), family: family.id })

          return {
            host,
            origin: "https://console.example.test",
            cookie: appCookie("system") + "=" + token,
            "x-csrf": proof(token, "system")
          }
        })
        const fresh = yield* signIn(now)
        const stale = yield* signIn(now - 3600000)
        const change = (headers: Record<string, string>, body: object) =>
          client.execute(
            HttpClientRequest.post("/system/retention", { headers }).pipe(HttpClientRequest.bodyJsonUnsafe(body))
          )

        const read = yield* client.execute(HttpClientRequest.get("/system/retention", { headers: stale }))
        assert.strictEqual(read.status, 200)
        const status = yield* Schema.decodeUnknownEffect(RetentionStatus)(yield* read.json)
        assert.deepInclude(status, { defaults: defaultRetention })
        assert.deepInclude(status.fixed, { target: "core.idempotency", days: 7 })
        const policy = { ...status.policy, activity: 14 }

        const refused = yield* change(stale, { revision: status.revision, policy })
        assert.strictEqual(refused.status, 403)
        assert.deepStrictEqual(yield* refused.json, { _tag: "FreshSignInRequired" })

        const invalid = yield* change(fresh, { revision: status.revision, policy: { ...policy, audit: 30 } })
        assert.strictEqual(invalid.status, 400)

        const changed = yield* change(fresh, { revision: status.revision, policy })
        assert.strictEqual(changed.status, 200)
        assert.deepStrictEqual(yield* changed.json, { revision: status.revision + 1 })

        const conflict = yield* change(fresh, { revision: status.revision, policy })
        assert.strictEqual(conflict.status, 409)
        assert.deepInclude(yield* conflict.json, { _tag: "Conflict" })

        const after = yield* client.execute(HttpClientRequest.get("/system/retention", { headers: fresh }))
        assert.deepInclude(yield* after.json, { policy, revision: status.revision + 1 })
      }).pipe(Effect.provide(server))
    }).pipe(Effect.scoped))
})
