import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { cancel, submitScheduled } from "@envoyos/workflows/Runs"
import { change, create, history, installRepair, list, trigger } from "@envoyos/workflows/Schedules"
import { preview } from "@envoyos/workflows/scheduling/Recurrence"
import { tick, tickBatch } from "@envoyos/workflows/scheduling/Tick"
import { runs } from "@envoyos/workflows/Schema"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { asMigrator } from "../fixtures/Migrator.ts"
import { TestFailure } from "../fixtures/TestFailure.ts"
import { wakes } from "../fixtures/Wakes.ts"
import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Schedules", (it) => {
  it.effect("resumes a paused schedule once across two concurrent runners and preserves manual run history", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const rule = { kind: "interval", everyMs: 60000 } as const
      const times = yield* preview(rule, yield* Clock.currentTimeMillis)
      const id = OwnerId.make(randomUUID())

      // The case lists the owner's schedules and counts every run, and the owner row is a singleton, so it starts with
      // its own owner and without the runs other cases left.
      yield* asMigrator(Effect.gen(function*() {
        const db = yield* Database
        yield* db.delete(runs)
        yield* db.delete(owner)
      }))
      const schedule = yield* Effect.gen(function*() {
        yield* (yield* Database).insert(owner).values({ id })
        const added = yield* create(id, { app: "alpha", job: "demo.echo", input: { message: "daily" }, rule })
        assert.strictEqual(added.nextAt, times[0])
        return yield* change(id, added.id, added.revision, "pause")
      }).pipe(Effect.provide(runtime))

      yield* TestClock.adjust("4 minutes")
      const tickBoth = Effect.all([tick(submitScheduled), tick(submitScheduled)], { concurrency: 2 })
      yield* Effect.gen(function*() {
        yield* tickBoth
        assert.isEmpty(yield* history(id, schedule.id))
        yield* change(id, schedule.id, schedule.revision, "resume")
        yield* tick(submitScheduled, ["beta"])
        assert.isEmpty(yield* history(id, schedule.id))

        // The paused window is not a misfire, so resuming never replays it.
        yield* tickBoth
        assert.isEmpty(yield* history(id, schedule.id))
        assert.containsSubset((yield* list(id))[0], { nextAt: times[4], lastSkippedAt: times[0], skipReason: "Paused" })

        yield* TestClock.adjust("1 minute")
        yield* tickBoth
        const entries = yield* history(id, schedule.id)
        assert.lengthOf(entries, 1)
        assert.strictEqual(entries[0].scheduledAt, times[4])
        yield* cancel(entries[0].run, id)

        const key = randomUUID()
        const manual = yield* trigger(id, schedule.id, key, submitScheduled)
        assert.strictEqual(yield* trigger(id, schedule.id, key, submitScheduled), manual)
        assert.lengthOf(yield* (yield* Database).select().from(runs), 2)
        yield* change(id, schedule.id, schedule.revision, "delete").pipe(
          expectFailure({ _tag: "ScheduleError", reason: "Conflict" })
        )
        yield* change(id, schedule.id, schedule.revision + 1, "delete")
        assert.isEmpty(yield* list(id))
        assert.lengthOf(yield* history(id, schedule.id), 2)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("uses the revised timezone and records bounded replay after a week offline", () => Effect.gen(function*() {
    yield* TestClock.setTime(Date.parse("2026-03-06T22:00:00Z"))
    const { runtime } = yield* Postgres
    yield* Effect.gen(function*() {
      const db = yield* Database
      yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
      const [{ id }] = yield* db.select({ id: owner.id }).from(owner)
      const definition = {
        app: "alpha",
        job: "demo.echo",
        input: { message: "daily" },
        rule: { kind: "cron" as const, expression: "0 8 * * *", timezone: "Asia/Kolkata" },
        misfire: "catch_up_all" as const,
        allowOverlap: true,
        catchUpLimit: 2
      }
      const saved = yield* create(id, definition)
      const rule = { ...definition.rule, timezone: "America/New_York" }
      const times = yield* preview(rule, yield* Clock.currentTimeMillis)
      const moved = yield* change(id, saved.id, saved.revision, { ...definition, rule })
      assert.strictEqual(moved.nextAt, times[0])
      yield* TestClock.adjust("7 days")
      yield* Effect.all([tick(submitScheduled), tick(submitScheduled)], { concurrency: 2 })
      const receipts = yield* history(id, saved.id)
      assert.deepStrictEqual(receipts.map((row) => row.scheduledAt), times.slice(0, 2))
      assert.strictEqual(times[1] - times[0], 23 * 3600000)
      assert.containsSubset((yield* list(id)).find((row) => row.id === saved.id)!, {
        skipReason: "Catch-up limit",
        lastSkippedAt: times[2]
      })
      yield* change(id, moved.id, moved.revision, "delete")
    }).pipe(Effect.provide(runtime))
  }))

  it.effect("wakes only the schedule task when a schedule is saved", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
        const [{ id }] = yield* db.select({ id: owner.id }).from(owner)
        const now = yield* Clock.currentTimeMillis
        let saved: { readonly id: string; readonly revision: number } | undefined

        const woken = yield* wakes(Effect.gen(function*() {
          saved = yield* create(id, {
            app: "alpha",
            job: "demo.echo",
            input: { message: "woken" },
            rule: { kind: "once", at: now + 60000 }
          })
        }))

        assert.deepStrictEqual(woken, ["workflows.schedules"])
        if (saved) yield* change(id, saved.id, saved.revision, "delete")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("a full batch of failing schedules neither starves a later due job nor fails the pass", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.insert(owner).values({ id: OwnerId.make(randomUUID()) }).onConflictDoNothing()
        const [{ id }] = yield* db.select({ id: owner.id }).from(owner)
        const now = yield* Clock.currentTimeMillis
        const blocked = yield* Effect.forEach(Array.from({ length: tickBatch + 1 }), () => create(id, {
          app: "alpha",
          job: "demo.echo",
          input: { message: "blocked" },
          rule: { kind: "once", at: now + 5000 }
        }))
        const ready = yield* create(id, {
          app: "beta",
          job: "demo.echo",
          input: { message: "ready" },
          rule: { kind: "once", at: now + 6000 }
        })
        yield* TestClock.adjust("7 seconds")
        const pass = tick((tx, request) =>
          request.app === "alpha" ? Effect.fail(new TestFailure({ reason: "offline" })) : submitScheduled(tx, request)
        )

        yield* pass
        assert.isEmpty(yield* history(id, blocked[0].id))
        assert.lengthOf(yield* history(id, ready.id), 1)

        yield* pass
        yield* pass
        const paused = (yield* list(id)).filter((row) => blocked.some((schedule) => schedule.id === row.id))
        assert.isTrue(paused.every((row) => row.paused && row.skipReason === "Failed to start"))

        for (const schedule of paused) yield* change(id, schedule.id, schedule.revision, "delete")
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("retries a rolled-back repair at its original instant and honors deletion after restart", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const principal = OwnerId.make(randomUUID())
      yield* Effect.gen(function*() {
        yield* installRepair()
        const [schedule] = yield* list(principal)
        assert.isNotNull(schedule.nextAt)
        yield* TestClock.setTime(schedule.nextAt!)
        yield* tick((tx, request) =>
          submitScheduled(tx, request).pipe(Effect.andThen(Effect.fail(new TestFailure({ reason: "stopped" }))))
        )
        assert.isEmpty(yield* history(principal, schedule.id))
        assert.strictEqual((yield* list(principal))[0].nextAt, schedule.nextAt)
        yield* tick(submitScheduled)
        const [entry] = yield* history(principal, schedule.id)
        assert.strictEqual(entry.scheduledAt, schedule.nextAt)
        yield* change(principal, schedule.id, schedule.revision, "delete")
        yield* installRepair()
        assert.isEmpty(yield* list(principal))
      }).pipe(Effect.provide(runtime))
    }))
})
