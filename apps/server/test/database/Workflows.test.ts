/**
 * Submission, dispatch, recovery and paging of durable runs.
 */
import { assert, describe, layer } from "@effect/vitest"
import { RunId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { begin, finish, recover } from "@envoyos/workflows/Attempts"
import { reserve, sweep } from "@envoyos/workflows/Queue"
import { get, inspect, page, submit } from "@envoyos/workflows/Runs"
import { attempts, runs } from "@envoyos/workflows/Schema"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { apps, echo, enrollment, report } from "../fixtures/DurableRuns.ts"
import { withoutTable } from "../fixtures/TableOutage.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Durable runs", (it) => {
  it.effect("returns one run for concurrent submissions with the same key", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { account } = yield* enrollment
      const command = echo(account)

      const [one, two] = yield* Effect.all([submit(command), submit(command)], { concurrency: 2 })

      assert.strictEqual(one.id, two.id)
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("refuses a resubmission with the same key and other input", () => Effect.gen(function*() {
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const { account } = yield* enrollment
      const command = echo(account)
      yield* submit(command)

      yield* submit({ ...command, input: { message: "Other" } }).pipe(
        expectFailure({ _tag: "JobError", reason: "Conflict" })
      )
    }).pipe(Effect.provide(runtime))
  }))

  describe("dispatch recovery", () => {
    // A run whose first dispatch was never acknowledged, swept and reserved again under generation 2.
    const redispatched = Effect.gen(function*() {
      const { account } = yield* enrollment
      const run = yield* submit(echo(account))
      yield* reserve(apps)
      assert.strictEqual((yield* reserve(apps))[0].id, run.id)

      yield* TestClock.adjust("61 seconds")
      yield* sweep()
      yield* reserve(apps)

      return run
    })

    it.effect("redelivers an unacknowledged dispatch under a new generation and fences the old one", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const run = yield* redispatched

          assert.isUndefined(yield* begin(run.id, 1, "stale", apps))
          assert.isDefined(yield* begin(run.id, 2, "primary", apps))
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("retries a run whose attempt lease expired", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const run = yield* redispatched
          yield* begin(run.id, 2, "primary", apps)

          yield* TestClock.adjust("61 seconds")
          yield* recover(apps)

          assert.strictEqual((yield* get(run.id)).status, "retrying")
        }).pipe(Effect.provide(runtime))
      }))

    it.effect("keeps the newest generation's result when an expired attempt finishes late", () =>
      Effect.gen(function*() {
        const { runtime } = yield* Postgres
        yield* Effect.gen(function*() {
          const run = yield* redispatched
          yield* begin(run.id, 2, "primary", apps)
          yield* TestClock.adjust("61 seconds")
          yield* recover(apps)
          yield* TestClock.adjust("10 seconds")
          yield* reserve(apps)
          yield* begin(run.id, 3, "secondary", apps)

          yield* finish(run.id, 2, { kind: "complete", output: "old" }, apps)
          yield* finish(run.id, 3, { kind: "complete", output: "new" }, apps)

          const result = yield* inspect(run.id)
          assert.strictEqual(result.run.output, "new")
          assert.deepStrictEqual(result.attempts.map((attempt) => attempt.outcome), ["retrying", "completed"])
          assert.deepStrictEqual(
            result.progress.map((entry) => entry.sequence),
            result.progress.map((_, index) => index)
          )
        }).pipe(Effect.provide(runtime))
      }))
  })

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
})
