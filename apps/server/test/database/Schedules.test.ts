import { assert, layer } from "@effect/vitest"
import { Database } from "@envoyos/database/Database"
import { owner } from "@envoyos/identity/passkeys/Schema"
import { cancel, submitScheduled } from "@envoyos/workflows/Runs"
import { change, create, history, installRepair, list, tick, trigger } from "@envoyos/workflows/Schedules"
import { preview } from "@envoyos/workflows/scheduling/Recurrence"
import { runs } from "@envoyos/workflows/Schema"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { Postgres } from "../setup/Postgres.ts"

layer(Postgres.layer, { timeout: "90 seconds" })("Schedules", (it) => {
  it.effect("resumes a paused schedule once across two concurrent runners and preserves manual run history", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const id = randomUUID()
      const rule = { kind: "interval", everyMs: 60000 } as const
      const times = yield* preview(rule, yield* Clock.currentTimeMillis)
      const schedule = yield* Effect.gen(function*() {
        const db = yield* Database
        yield* db.insert(owner).values({ id })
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
        yield* tickBoth
        const entries = yield* history(id, schedule.id)
        assert.lengthOf(entries, 1)
        assert.strictEqual(entries[0].scheduledAt, times[0])
        assert.strictEqual((yield* list(id))[0].nextAt, times[4])

        yield* TestClock.adjust("1 minute")
        yield* tickBoth
        assert.lengthOf(yield* history(id, schedule.id), 1)
        yield* cancel(entries[0].run, id)

        const key = randomUUID()
        const manual = yield* trigger(id, schedule.id, key, submitScheduled)
        assert.strictEqual(yield* trigger(id, schedule.id, key, submitScheduled), manual)
        assert.lengthOf(yield* (yield* Database).select().from(runs), 2)
        assert.include(yield* Effect.flip(change(id, schedule.id, schedule.revision, "delete")), { reason: "Conflict" })
        yield* change(id, schedule.id, schedule.revision + 1, "delete")
        assert.isEmpty(yield* list(id))
        assert.lengthOf(yield* history(id, schedule.id), 2)
      }).pipe(Effect.provide(runtime))
    }))

  it.effect("retries a rolled-back repair at its original instant and honors deletion after restart", () =>
    Effect.gen(function*() {
      const { runtime } = yield* Postgres
      const principal = randomUUID()
      yield* Effect.gen(function*() {
        yield* installRepair()
        const [schedule] = yield* list(principal)
        assert.isNotNull(schedule.nextAt)
        yield* TestClock.setTime(schedule.nextAt!)
        yield* Effect.flip(
          tick((tx, request) => submitScheduled(tx, request).pipe(Effect.andThen(Effect.fail("stopped"))))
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
