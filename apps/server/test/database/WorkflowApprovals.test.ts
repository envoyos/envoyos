/**
 * Owner decisions on durable runs: approvals that expire, approved drafts and uncertain external outcomes.
 */
import { assert, describe, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import * as Approvals from "@envoyos/workflows/Approvals"
import { begin, finish } from "@envoyos/workflows/Attempts"
import { reserve, sweep } from "@envoyos/workflows/Queue"
import { cancel, get, inspect, retry, submit } from "@envoyos/workflows/Runs"
import { reports } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { apps, echo, enrollment, report } from "../fixtures/DurableRuns.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Durable run decisions", (it) => {
  describe("approval expiry", () => {
    // A report draft whose approval window closed without a decision, after the sweep timed it out.
    const expired = Effect.gen(function*() {
      const { account } = yield* enrollment
      const run = yield* submit(report(account))
      yield* reserve(apps)
      yield* begin(run.id, 1, "primary", apps)
      yield* finish(run.id, 1, { kind: "approval", checkpoint: { draft: true } }, apps)
      const [decision] = yield* Approvals.list(account)
      yield* TestClock.adjust("16 minutes")

      return { account, run, decision }
    })

    it.effect("refuses an approval after the window closes and withdraws the draft", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { account, run, decision } = yield* expired

          yield* Approvals.decide(decision.id, account, decision.digest, "approve").pipe(
            expectFailure({ _tag: "JobError", reason: "Expired" })
          )
          yield* sweep()

          const result = yield* inspect(run.id)
          assert.strictEqual(result.run.status, "timed_out")
          assert.strictEqual(result.progress.at(-1)?.detail, "draft withdrawn")
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("links one manual retry per key to the timed-out run", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { run } = yield* expired
          yield* sweep()
          const key = randomUUID()

          const replacement = yield* retry(run.id, key)

          assert.strictEqual(replacement.parent, run.id)
          assert.strictEqual((yield* retry(run.id, key)).id, replacement.id)
        }).pipe(Effect.provide(runtime))
      }))
  })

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
      assert.include(woken, "workflows.queue")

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

  describe("uncertain external outcomes", () => {
    const uncertain = Effect.gen(function*() {
      const { account } = yield* enrollment
      const row = yield* submit(echo(account))
      yield* reserve(apps)
      yield* begin(row.id, 1, "primary", apps)
      yield* finish(row.id, 1, { kind: "uncertain" }, apps)

      return { account, row }
    })

    it.effect("hold the run for the owner and refuse a retry", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { row } = yield* uncertain

          assert.strictEqual((yield* get(row.id)).status, "reconciling")
          yield* retry(row.id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("complete on the owner's confirmation and accept no later signal or retry", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { account, row } = yield* uncertain

          const done = yield* Approvals.signal(row.id, account, 1, "confirmed")

          assert.strictEqual(done.status, "completed")
          yield* Approvals.signal(row.id, account, 1, "absent").pipe(
            expectFailure({ _tag: "JobError", reason: "Conflict" })
          )
          yield* retry(row.id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("stay cancelled when the owner cancelled before the outcome turned out absent", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { account } = yield* enrollment
          const row = yield* submit(echo(account))
          yield* reserve(apps)
          yield* begin(row.id, 1, "primary", apps)
          yield* cancel(row.id, account)
          yield* finish(row.id, 1, { kind: "uncertain" }, apps)
          assert.strictEqual((yield* get(row.id)).status, "reconciling")

          const resolved = yield* Approvals.signal(row.id, account, 1, "absent")

          assert.strictEqual(resolved.status, "cancelled")
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("publish an approved report whose upload the owner confirms", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const { db, account } = yield* enrollment
          const run = yield* submit(report(account))
          yield* reserve(apps)
          yield* begin(run.id, 1, "primary", apps)
          yield* finish(run.id, 1, { kind: "approval", checkpoint: { draft: true } }, apps)
          const decision = (yield* Approvals.list(account)).find((item) => item.run === run.id)!
          yield* Approvals.decide(decision.id, account, decision.digest, "approve")
          yield* reserve(apps)
          yield* begin(run.id, 2, "primary", apps)
          yield* finish(run.id, 2, { kind: "uncertain" }, apps)

          assert.strictEqual((yield* Approvals.signal(run.id, account, 2, "confirmed")).status, "completed")

          const [published] = yield* db.select().from(reports).where(eq(reports.run, run.id))
          assert.isNotNull(published.published)
        }).pipe(Effect.provide(runtime))
      }))
  })
})
