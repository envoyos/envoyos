import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { guests, invitations } from "@envoyos/identity/access/Schema"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { vault } from "@envoyos/identity/Schema"
import { overrides, revisions } from "@envoyos/settings/Schema"
import * as Approvals from "@envoyos/workflows/Approvals"
import { begin, finish, recover } from "@envoyos/workflows/Attempts"
import { reserve, sweep } from "@envoyos/workflows/Queue"
import { prune } from "@envoyos/workflows/Retention"
import { cancel, get, inspect, retry, submit } from "@envoyos/workflows/Runs"
import { eq } from "drizzle-orm"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

const account = randomUUID()
const apps = ["alpha"]
const enrollment = Effect.gen(function*() {
  const db = yield* Database
  yield* db.insert(owner).values({ id: account }).onConflictDoNothing()
  return db
})
const echo = () => ({ app: "alpha", owner: account, job: "demo.echo", key: randomUUID(), input: { message: "Hello" } })
const report = () => ({
  app: "alpha",
  owner: account,
  job: "report.generate",
  key: randomUUID(),
  input: { resourceId: randomUUID() }
})

layer(Postgres.layer, { timeout: "90 seconds" })("Durable runs", (it) => {
  it.effect("recovers an unacknowledged dispatch and fences expired generations", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      yield* enrollment
      const command = echo()
      const [one, two] = yield* Effect.all([submit(command), submit(command)], { concurrency: 2 })
      assert.strictEqual(one.id, two.id)
      assert.strictEqual((yield* Effect.flip(submit({ ...command, input: { message: "Other" } })))._tag, "JobError")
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

      yield* TestClock.adjust("91 days")
      assert.include((yield* prune(90, false)).runs, one.id)
      assert.lengthOf((yield* inspect(one.id)).attempts, 2)
      yield* prune(90, true)
      assert.lengthOf((yield* inspect(one.id)).attempts, 0)
      assert.strictEqual((yield* submit(command)).id, one.id)
    }).pipe(Effect.provide(runtime))
  }))
  it.effect("expires approval, compensates the draft and links a single manual retry", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      yield* enrollment
      const run = yield* submit(report())
      yield* reserve(apps)
      yield* begin(run.id, 1, "primary", apps)
      yield* finish(run.id, 1, { kind: "approval", checkpoint: { draft: true } }, apps)
      const [decision] = yield* Approvals.list(account)
      yield* TestClock.adjust("16 minutes")
      assert.strictEqual(
        (yield* Effect.flip(Approvals.decide(decision.id, account, decision.digest, "approve")))._tag,
        "JobError"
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
  it.effect("stops a retry after guest revocation or a changed integration binding", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const db = yield* enrollment
      const guest = randomUUID()
      const grant = randomUUID()
      const bindingId = randomUUID()
      const expires = (yield* Clock.currentTimeMillis) + 50000

      yield* db.insert(guests).values({ id: guest })
      yield* db.insert(invitations).values({
        id: grant,
        guestId: guest,
        app: "alpha",
        role: "tester",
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
      const demo = yield* submit({ ...echo(), guest: true, owner: guest })
      const draft = report()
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
  it.effect("blocks automatic replay until the owner resolves an uncertain external outcome", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        yield* enrollment
        const row = yield* submit(echo())
        yield* reserve(apps)
        yield* begin(row.id, 1, "primary", apps)
        yield* finish(row.id, 1, { kind: "uncertain" }, apps)
        assert.strictEqual((yield* get(row.id)).status, "reconciling")
        yield* Effect.flip(retry(row.id, randomUUID()))
        const done = yield* Approvals.signal(row.id, account, 1, "confirmed")
        assert.strictEqual(done.status, "completed")
        yield* Effect.flip(Approvals.signal(row.id, account, 1, "absent"))
        yield* Effect.flip(retry(row.id, randomUUID()))
      }).pipe(Effect.provide(runtime))
    }))
})
