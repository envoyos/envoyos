/**
 * Durable runs that lose their authorization between attempts, and owner storage controls.
 */
import { assert, describe, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { vault } from "@envoyos/identity/Schema"
import { bindings, connections, grants } from "@envoyos/integrations/Schema"
import { BindingId, GuestId } from "@envoyos/sdk/Identifiers"
import { overrides, revisions } from "@envoyos/settings/Schema"
import { charge, release } from "@envoyos/storage/uploads/Native"
import { expectFailure } from "@envoyos/testing/Failures"
import { begin, finish } from "@envoyos/workflows/Attempts"
import { reserve, sweep } from "@envoyos/workflows/Queue"
import { get, submit } from "@envoyos/workflows/Runs"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { changeCapability, workloads } from "../../src/modules/workspace/Workloads.ts"
import { apps, echo, enrollment, report } from "../fixtures/DurableRuns.ts"
import { asRequest } from "../fixtures/Request.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Durable run authorization", (it) => {
  describe("owner storage controls", () => {
    const controls = Effect.gen(function*() {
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

      return { db, operator, toggle, item, write }
    })

    it.effect("require a fresh sign-in to block storage", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { toggle } = yield* controls

          yield* toggle(true, false).pipe(expectFailure({ _tag: "FreshSignInRequired" }))
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("roll back a charge whose write fails", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { db, item, operator } = yield* controls
          const stored = db.transaction((tx) => workloads().pipe(asRequest({ ...operator, tx }))).pipe(
            Effect.map(([installation]) => installation.storage.stored)
          )
          const before = yield* stored

          const interrupted = new TestFailure({ reason: "interrupted" })
          assert.strictEqual(
            yield* Effect.flip(charge(db, item, 1, Effect.fail(interrupted), Effect.void)),
            interrupted
          )

          assert.strictEqual(yield* stored, before)
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("block new writes without preventing cleanup", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { db, item, operator, toggle, write } = yield* controls
          yield* write

          yield* toggle(true)

          const [installation] = yield* db.transaction((tx) => workloads().pipe(asRequest({ ...operator, tx })))
          assert.deepStrictEqual(installation.blocked, ["storage"])
          assert.strictEqual(installation.storage.stored, 50)
          yield* write.pipe(expectFailure({ _tag: "Forbidden" }))
          yield* release(db, item, Effect.void)
          yield* toggle(false)
          yield* write
          yield* release(db, item, Effect.void)
        }).pipe(Effect.provide(runtime))
      }))
  })

  it.effect("stops a retry once the guest's invitation is revoked", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { db, account } = yield* enrollment
      const guest = GuestId.make(randomUUID())
      const grant = randomUUID()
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
      const demo = yield* submit({ ...echo(account), guest: true, owner: guest })
      yield* reserve(apps)
      yield* begin(demo.id, 1, "primary", apps)
      yield* finish(demo.id, 1, { kind: "failure", temporary: true, reason: "Offline" }, apps)

      yield* db.update(invitations).set({ revoked: true }).where(eq(invitations.id, grant))
      yield* TestClock.adjust("10 seconds")
      yield* reserve(apps)

      assert.isUndefined(yield* begin(demo.id, 2, "primary", apps))
      assert.strictEqual((yield* get(demo.id)).failure, "AuthorizationChanged")
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("stops a retry once its integration setting changes revision", () => Effect.gen(function*() {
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
      const bound = yield* submit({ ...draft, input: { ...draft.input, bindingId } })
      yield* reserve(apps)
      yield* begin(bound.id, 1, "primary", apps)
      yield* finish(bound.id, 1, { kind: "failure", temporary: true, reason: "Offline" }, apps)

      yield* db.update(revisions).set({ revision: 2 }).where(eq(revisions.owner, account))
      yield* TestClock.adjust("10 seconds")
      yield* reserve(apps)

      assert.isUndefined(yield* begin(bound.id, 2, "primary", apps))
      assert.strictEqual((yield* get(bound.id)).failure, "AuthorizationChanged")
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
})
