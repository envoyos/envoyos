import { NodeHttpServer } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { sha256Base64Url } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { families, sessions, vault } from "@envoyos/identity/Schema"
import { appCookie, proof } from "@envoyos/identity/Sessions"
import { bindings, connections, grants } from "@envoyos/integrations/Schema"
import { BindingId, OwnerId, PrincipalId, RunId } from "@envoyos/sdk/Identifiers"
import { overrides, revisions } from "@envoyos/settings/Schema"
import { charge, release } from "@envoyos/storage/uploads/Native"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Approvals from "@envoyos/workflows/Approvals"
import { begin, finish, recover } from "@envoyos/workflows/Attempts"
import { reserve, sweep } from "@envoyos/workflows/Queue"
import { expireSteps } from "@envoyos/workflows/Retention"
import { cancel, get, inspect, page, retry, submit } from "@envoyos/workflows/Runs"
import { attempts, reports, runs, steps } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { HttpClient, HttpClientRequest, HttpRouter, HttpServer } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { asMigrator } from "../fixtures/Migrator.ts"
import { asRequest } from "../fixtures/Request.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { wakes } from "../fixtures/Wakes.ts"

import { management } from "../../src/modules/workflows/Http.ts"
import { changeCapability, workloads } from "../../src/modules/workspace/Workloads.ts"
import { freshSignIn, ownerSession } from "../../src/platform/http/security/Sessions.ts"
import { Postgres } from "../setup/Postgres.ts"
import { exerciseHourly, exerciseWorker } from "./InstalledJobs.ts"

const apps = ["alpha"]

// The owner is a singleton, so every case shares one. The queue hands out every queued run of an app, and cases bind
// the owner's integration setting, so each case starts with no runs and no setting of its own.
const account = OwnerId.make(randomUUID())
const enrollment = Effect.gen(function*() {
  const db = yield* Database

  yield* db.insert(owner).values({ id: account }).onConflictDoNothing()
  yield* db.delete(runs)

  // The runtime role never deletes a setting revision, so the migrator clears them.
  yield* asMigrator(Effect.gen(function*() {
    const admin = yield* Database

    yield* admin.delete(overrides).where(eq(overrides.owner, account))
    yield* admin.delete(revisions).where(eq(revisions.owner, account))
  }))

  return { db, account }
})
const echo = (account: OwnerId) => ({
  app: "alpha",
  owner: account,
  job: "demo.echo",
  key: randomUUID(),
  input: { message: "Hello" }
})
const report = (account: OwnerId) => ({
  app: "alpha",
  owner: account,
  job: "report.generate",
  key: randomUUID(),
  input: { resourceId: randomUUID() }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Durable runs", (it) => {
  it.effect("redelivers committed installed work once and checks live MCP approvals", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* enrollment.pipe(Effect.flatMap(({ account }) => exerciseWorker(account)), Effect.provide(runtime))
  }))

  it.effect("an hourly job claims on its window", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* enrollment.pipe(Effect.andThen(exerciseHourly()), Effect.provide(runtime))
    }))

  it.effect("owner storage controls block new writes without preventing cleanup", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { db, account } = yield* enrollment
        const app = "sample"
        const operator = {
          actor: { kind: "owner" as const, id: account, fresh: true },
          apps: [app],
          now: 0,
          traceId: randomUUID(),
          origin: "https://api.os.localhost"
        }
        const toggle = (blocked: boolean, fresh = true) =>
          db.transaction((tx) =>
            changeCapability({ app, capability: "storage", blocked }).pipe(
              asRequest({ ...operator, tx, actor: { ...operator.actor, fresh } })
            )
          )
        const item = { app, owner: account, key: "example" }
        const write = charge(db, item, 50, Effect.void, Effect.void)

        yield* write
        yield* toggle(true, false).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        assert.strictEqual(
          yield* Effect.flip(charge(db, item, 1, Effect.fail("interrupted"), Effect.void)),
          "interrupted"
        )
        yield* toggle(true)
        const [installation] = yield* db.transaction((tx) => workloads().pipe(asRequest({ ...operator, tx })))
        assert.deepStrictEqual(installation.blocked, ["storage"])
        assert.strictEqual(installation.storage.stored, 50)
        yield* write.pipe(expectFailure({ _tag: "Forbidden" }))
        yield* release(db, item, Effect.void)
        yield* toggle(false)
        yield* write
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("recovers an unacknowledged dispatch and fences expired generations", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { account } = yield* enrollment
      const command = echo(account)
      const [one, two] = yield* Effect.all([submit(command), submit(command)], { concurrency: 2 })
      assert.strictEqual(one.id, two.id)
      yield* submit({ ...command, input: { message: "Other" } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Conflict" })
      )
      yield* reserve(apps)
      assert.strictEqual((yield* reserve(apps))[0].id, one.id)
      yield* TestClock.adjust("61 seconds")
      yield* sweep()
      yield* reserve(apps)
      assert.isUndefined(yield* begin(one.id, 1, "stale", apps))
      assert.isDefined(yield* begin(one.id, 2, "primary", apps))
      yield* TestClock.adjust("61 seconds")
      yield* recover(apps)
      assert.strictEqual((yield* get(one.id)).status, "retrying")
      yield* TestClock.adjust("10 seconds")
      yield* reserve(apps)
      yield* begin(one.id, 3, "secondary", apps)
      yield* finish(one.id, 2, { kind: "complete", output: "old" }, apps)
      yield* finish(one.id, 3, { kind: "complete", output: "new" }, apps)
      const result = yield* inspect(one.id)
      assert.strictEqual(result.run.output, "new")
      assert.deepStrictEqual(result.attempts.map((a) => a.outcome), ["retrying", "completed"])
      assert.deepStrictEqual(result.progress.map((p) => p.sequence), result.progress.map((_, i) => i))
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("recovers other attempts when one cannot finish and sets the failing run aside", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { db, account } = yield* enrollment
        const now = yield* Clock.currentTimeMillis
        const running = {
          digest: "d",
          input: {},
          status: "running" as const,
          created: now,
          updated: now,
          due: now,
          deadline: now + 3600000
        }
        // An owner run reads core.owner to finish. A system run does not, so only the first fails below.
        const [owned, system] = yield* db.insert(runs).values([
          { ...running, app: "alpha", job: "demo.echo", principal: account, key: randomUUID() },
          { ...running, app: "system", job: "search.repair", principal: "system", key: randomUUID() }
        ]).returning()
        yield* db.insert(attempts).values([owned, system].map((run) => ({
          run: run.id,
          generation: 1,
          machine: "lost",
          started: now,
          lease: now - 1
        })))

        // The scheduler keeps one pass and its failure counts across runs.
        const pass = recover(apps)

        yield* withoutTable("core.owner", Effect.all([pass, pass], { discard: true }))
        assert.strictEqual((yield* get(system.id)).status, "retrying")
        assert.strictEqual((yield* get(owned.id)).status, "running")

        yield* withoutTable("core.owner", pass)
        const result = yield* inspect(owned.id)
        assert.strictEqual(result.run.status, "reconciling")
        assert.deepStrictEqual(result.attempts.map((attempt) => attempt.outcome), ["reconciling"])
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("ignores an unfinished attempt of an earlier generation", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const now = yield* Clock.currentTimeMillis
      const [run] = yield* db.insert(runs).values({
        app: "alpha",
        job: "demo.echo",
        principal: account,
        key: randomUUID(),
        digest: "d",
        input: {},
        status: "running",
        generation: 2,
        created: now,
        updated: now,
        due: now,
        deadline: now + 3600000
      }).returning()
      yield* db.insert(attempts).values([
        { run: run.id, generation: 1, machine: "stale", started: now, lease: now - 1 },
        { run: run.id, generation: 2, machine: "current", started: now, lease: now + 60000 }
      ])

      // A stale lease would make the pass due again at once, forever.
      const outcome = yield* recover(apps)
      assert.strictEqual(outcome._tag, "Idle")
      assert.isTrue(outcome._tag === "Idle" && (outcome.next === undefined || outcome.next > now))
      assert.strictEqual((yield* get(run.id)).status, "running")
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("pages 120 runs as 100 and 20 by cursor", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const now = yield* Clock.currentTimeMillis

      // Pairs share a creation time, so the cursor must break ties by ID.
      yield* db.insert(runs).values(Array.from({ length: 120 }, (_, i) => ({
        app: "alpha",
        job: "demo.echo",
        principal: account,
        key: randomUUID(),
        digest: "d",
        input: {},
        status: "completed" as const,
        created: now - Math.floor(i / 2),
        updated: now,
        due: now,
        deadline: now + 3600000
      })))

      const first = yield* page()
      const second = yield* page({ before: RunId.make(first.next!) })

      assert.lengthOf(first.items, 100)
      assert.isNotNull(first.next)
      assert.lengthOf(second.items, 20)
      assert.isNull(second.next)
      assert.strictEqual(new Set([...first.items, ...second.items].map((run) => run.id)).size, 120)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("expires approval, compensates the draft and links a single manual retry", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { account } = yield* enrollment
      const run = yield* submit(report(account))
      yield* reserve(apps)
      yield* begin(run.id, 1, "primary", apps)
      yield* finish(run.id, 1, { kind: "approval", checkpoint: { draft: true } }, apps)
      const [decision] = yield* Approvals.list(account)
      yield* TestClock.adjust("16 minutes")
      yield* Approvals.decide(decision.id, account, decision.digest, "approve").pipe(
        expectFailure({ _tag: "JobError", reason: "Expired" })
      )
      yield* sweep()
      const result = yield* inspect(run.id)
      assert.strictEqual(result.run.status, "timed_out")
      assert.strictEqual(result.progress.at(-1)?.detail, "draft withdrawn")
      const key = randomUUID()
      const replacement = yield* retry(run.id, key)
      assert.strictEqual(replacement.parent, run.id)
      assert.strictEqual((yield* retry(run.id, key)).id, replacement.id)
      yield* cancel(replacement.id, account)
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("publishes an approved draft after the decision window closes", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const run = yield* submit(report(account))

      yield* reserve(apps)
      yield* begin(run.id, 1, "primary", apps)
      yield* finish(run.id, 1, { kind: "approval", checkpoint: { draft: true } }, apps)
      const decision = (yield* Approvals.list(account)).find((item) => item.run === run.id)!
      const woken = yield* wakes(Approvals.decide(decision.id, account, decision.digest, "approve"))
      assert.include(woken, "workflows")

      yield* reserve(apps)
      yield* begin(run.id, 2, "primary", apps)
      yield* TestClock.adjust("16 minutes")
      yield* finish(run.id, 2, { kind: "complete", output: { published: true } }, apps)

      const result = yield* get(run.id)
      assert.strictEqual(result.status, "completed")
      assert.deepStrictEqual(result.output, { published: true })

      const [published] = yield* db.select().from(reports).where(eq(reports.run, run.id))
      assert.isNotNull(published.published)
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("stops a retry after guest revocation or a changed integration binding", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const guest = PrincipalId.make(randomUUID())
      const grant = randomUUID()
      const bindingId = BindingId.make(randomUUID())
      const expires = (yield* Clock.currentTimeMillis) + 50000

      yield* db.insert(guests).values({ id: guest })
      yield* db.insert(invitations).values({
        id: grant,
        guestId: guest,
        app: "alpha",
        role: "tester",
        workspace: "demo",
        confirmed: true,
        digest: randomUUID(),
        label: "demo",
        owner: account,
        redeemUntil: expires,
        expires
      })
      const key = "integration.credential"
      yield* db.insert(vault).values({
        id: bindingId,
        owner: account,
        service: "alpha",
        purpose: "integration",
        version: "1",
        ciphertext: "opaque"
      })
      yield* db.insert(revisions).values({ owner: account, key, revision: 1 })
      yield* db.insert(overrides).values({
        owner: account,
        key,
        scope: "application",
        target: "alpha",
        version: 1,
        revision: 1,
        value: bindingId
      })
      const demo = yield* submit({ ...echo(account), guest: true, owner: guest })
      const draft = report(account)
      const bound = yield* submit({ ...draft, input: { ...draft.input, bindingId } })
      yield* reserve(apps)
      for (const row of [demo, bound]) {
        yield* begin(row.id, 1, "primary", apps)
        yield* finish(row.id, 1, { kind: "failure", temporary: true, reason: "Offline" }, apps)
      }
      yield* db.update(invitations).set({ revoked: true }).where(eq(invitations.id, grant))
      yield* db.update(revisions).set({ revision: 2 }).where(eq(revisions.owner, account))
      yield* TestClock.adjust("10 seconds")
      yield* reserve(apps)
      for (const row of [demo, bound]) {
        assert.isUndefined(yield* begin(row.id, 2, "primary", apps))
        assert.strictEqual((yield* get(row.id)).failure, "AuthorizationChanged")
      }
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("requeues a dispatch whose authorization check hit a database error", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const bindingId = BindingId.make(randomUUID())
      const key = "integration.credential"

      yield* db.insert(vault).values({
        id: bindingId,
        owner: account,
        service: "alpha",
        purpose: "integration",
        version: "1",
        ciphertext: "opaque"
      })
      yield* db.insert(revisions).values({ owner: account, key, revision: 1 })
      yield* db.insert(overrides).values({
        owner: account,
        key,
        scope: "application",
        target: "alpha",
        version: 1,
        revision: 1,
        value: bindingId
      })
      const draft = report(account)
      const run = yield* submit({ ...draft, input: { ...draft.input, bindingId } })

      // The run now resolves through a slot binding, whose provider lookup reads integrations.targets.
      const [connection] = yield* db.insert(connections).values({
        owner: account,
        provider: "github",
        origin: "https://api.github.com",
        subject: "octocat",
        label: "GitHub",
        credential: bindingId,
        scopes: []
      }).returning()
      yield* db.insert(bindings).values({
        id: bindingId,
        owner: account,
        app: "alpha",
        slot: "source",
        environment: "production",
        connection: connection.id,
        connectionRevision: 1,
        kind: "repository",
        target: "envoyos/envoyos"
      })
      yield* db.insert(grants).values({ binding: bindingId, operation: "github.issues.list", principal: account })

      yield* reserve(apps)
      yield* withoutTable("integrations.targets", begin(run.id, 1, "primary", apps)).pipe(
        expectFailure({ _tag: "EffectDrizzleQueryError" })
      )
      assert.strictEqual((yield* get(run.id)).status, "dispatching")

      yield* TestClock.adjust("61 seconds")
      yield* sweep()
      assert.containsSubset(yield* get(run.id), { status: "queued", generation: 2, failure: null })
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("clears a deleted binding from its runs and refuses to dispatch them", () => Effect.gen(function*() {
    const { backup, runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const credential = randomUUID()

      yield* db.insert(vault).values({
        id: credential,
        owner: account,
        service: "github",
        purpose: "integration",
        version: "1",
        ciphertext: "opaque"
      })
      const [connection] = yield* db.insert(connections).values({
        owner: account,
        provider: "github",
        origin: "https://api.github.com",
        subject: "octocat",
        label: "GitHub",
        credential,
        scopes: []
      }).returning()
      const [slot] = yield* db.insert(bindings).values({
        owner: account,
        app: "alpha",
        slot: "report",
        environment: "production",
        connection: connection.id,
        connectionRevision: 1,
        kind: "repository",
        target: "envoyos/envoyos"
      }).returning()
      const run = yield* submit(report(account))
      yield* db.update(runs).set({ binding: slot.id, bindingRevision: slot.revision }).where(eq(runs.id, run.id))

      // The runtime never deletes a binding, so the migrator stands in for whatever removes one.
      yield* Effect.gen(function*() {
        yield* (yield* Database).delete(bindings).where(eq(bindings.id, slot.id))
      }).pipe(Effect.provide(Layer.fresh(backup)))

      assert.isNull((yield* get(run.id)).binding)
      yield* reserve(apps)
      assert.isUndefined(yield* begin(run.id, 1, "primary", apps))
      assert.strictEqual((yield* get(run.id)).failure, "AuthorizationChanged")
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("blocks automatic replay until the owner resolves an uncertain external outcome", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const { account } = yield* enrollment
        const row = yield* submit(echo(account))
        yield* reserve(apps)
        yield* begin(row.id, 1, "primary", apps)
        yield* finish(row.id, 1, { kind: "uncertain" }, apps)
        assert.strictEqual((yield* get(row.id)).status, "reconciling")
        yield* retry(row.id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
        const done = yield* Approvals.signal(row.id, account, 1, "confirmed")
        assert.strictEqual(done.status, "completed")
        yield* Approvals.signal(row.id, account, 1, "absent").pipe(
          expectFailure({ _tag: "JobError", reason: "Conflict" })
        )
        yield* retry(row.id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("dispatches an eligible job past 128 pending runs in a saturated group", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const now = yield* Clock.currentTimeMillis

      yield* db.insert(runs).values(Array.from({ length: 128 }, () => ({
        app: "blocked",
        principal: account,
        job: "demo.echo",
        status: "queued" as const,
        key: randomUUID(),
        digest: "fixture",
        input: { message: "Hello" },
        created: now,
        updated: now,
        due: now,
        deadline: now + 60000,
        priority: 4
      })))
      const target = yield* submit({ ...report(account), app: "beta" })
      const offered = yield* reserve(["blocked", "beta"])
      assert.include(offered.map((item) => item.id), target.id)
      assert.isAtMost(offered.filter((item) => item.app === "blocked").length, 2)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("exposes only journal metadata, filters runs by app and accepts a fresh owner decision once", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const { group, layer: routes } = management()
      const server = HttpRouter.serve(
        HttpApiBuilder.layer(HttpApi.make("workspace").add(group)).pipe(
          Layer.provide(routes),
          Layer.provide([ownerSession(apps), freshSignIn])
        ),
        { disableListenLog: true, disableLogger: true }
      ).pipe(Layer.provideMerge(NodeHttpServer.layerTest))
      yield* Effect.gen(function*() {
        const { db, account } = yield* enrollment
        const client = yield* HttpClient.HttpClient
        const now = yield* Clock.currentTimeMillis
        const id = RunId.make(randomUUID())
        const host = new URL(HttpServer.formatAddress((yield* HttpServer.HttpServer).address)).host
        const makeCookie = Effect.fnUntraced(function*(verified: number) {
          const token = randomUUID()
          const [family] = yield* db.insert(families).values({
            subject: account,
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
        const stale = yield* makeCookie(now - 300000)
        const fresh = yield* makeCookie(now)
        yield* db.insert(runs).values({
          id,
          principal: account,
          app: randomUUID(),
          job: "notes.send",
          journaled: true,
          key: "sample",
          digest: "private",
          input: {},
          status: "reconciling",
          failure: "EffectUncertain",
          created: 10,
          updated: now - 31 * 86400000,
          deadline: now + 600000,
          due: 10
        })
        yield* db.insert(steps).values({
          run: id,
          name: "deliver",
          mode: "external",
          generation: 1,
          digest: "private",
          attempts: 1,
          state: "uncertain",
          updated: 12,
          result: "private"
        })
        const path = "/system/runs/" + id
        const decide = (headers: Record<string, string>, generation = 1) =>
          client.execute(
            HttpClientRequest.post(path + "/resolve", { headers }).pipe(
              HttpClientRequest.bodyJsonUnsafe({ decision: "cancel", generation })
            )
          )
        const staleReply = yield* decide(stale)
        assert.deepEqual(yield* staleReply.json, { _tag: "FreshSignInRequired" })
        assert.strictEqual(staleReply.status, 403)
        assert.strictEqual((yield* decide({ host })).status, 401)
        assert.strictEqual((yield* decide({ ...fresh, "x-csrf": "invalid" })).status, 401)
        yield* expireSteps(now - 30 * 86400000, 100)
        const journal = yield* client.execute(HttpClientRequest.get(path + "/journal", { headers: fresh }))
        assert.strictEqual(journal.status, 200)
        assert.deepStrictEqual(yield* journal.json, {
          generation: 1,
          status: "reconciling",
          journaled: true,
          nextRetry: null,
          canResume: false,
          canCancel: true,
          steps: [{ name: "deliver", mode: "external", state: "uncertain", attempts: 1, updated: 12, due: null }]
        })

        const notes = yield* submit({ ...echo(account), app: "notes" })
        const listed = yield* client.execute(HttpClientRequest.get("/system/runs?app=notes", { headers: fresh }))
        const page = yield* Schema.decodeUnknownEffect(
          Schema.Struct({
            items: Schema.Array(Schema.Struct({ id: Schema.String })),
            next: Schema.NullOr(Schema.String)
          })
        )(yield* listed.json)
        assert.deepStrictEqual(page.items.map((run) => run.id), [notes.id])

        assert.strictEqual((yield* decide(fresh, 2)).status, 409)
        assert.strictEqual((yield* decide(fresh)).status, 200)
        assert.strictEqual((yield* decide(fresh)).status, 409)
        yield* db.update(runs).set({ updated: now - 31 * 86400000 }).where(eq(runs.id, id))
        yield* expireSteps(now - 30 * 86400000, 100)
        assert.isEmpty(yield* db.select().from(steps).where(eq(steps.run, id)))
      }).pipe(Effect.provide(server.pipe(Layer.provideMerge(runtime))))
    }))
})
