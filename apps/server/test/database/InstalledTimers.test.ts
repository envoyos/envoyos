/**
 * Timers an installed app registers for itself, and how the scheduler fires, replaces and stops them.
 */
import { assert, layer } from "@effect/vitest"
import { expectFailure } from "@envoyos/testing/Failures"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { change, history, trigger } from "@envoyos/workflows/Schedules"
import { tick } from "@envoyos/workflows/scheduling/Tick"
import { Clock, Effect, type Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { jobs } from "../../src/modules/workflows/Jobs.ts"
import { documentRequest, installedWorker, seedNotes } from "../fixtures/InstalledWorker.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

// A Notes worker and a reminder due ten seconds from now.
const reminders = Effect.gen(function*() {
  const seeded = yield* seedNotes()
  const worker = yield* installedWorker(seeded.installation, seeded.token)
  const app = seeded.installation.id
  const account = seeded.actor.id
  const request = documentRequest()
  const instant = (yield* Clock.currentTimeMillis) + 10000
  const timer = {
    ...request,
    key: "reminder:note",
    rule: { kind: "once", at: instant },
    expiresAfterMs: 60000,
    misfire: "catch_up_once"
  }
  const register = (value: Schema.Json) => jobs(app, account, request.job, { _tag: "Register", timer: value })
  const read = (key: string) => jobs(app, account, key, { _tag: "InspectTimer", key })
  const stop = (key: string, revision: number) => jobs(app, account, key, { _tag: "CancelTimer", key, revision })

  return { ...seeded, ...worker, app, account, request, instant, timer, register, read, stop }
})

const identified = (value: unknown) =>
  typeof value === "object" && value !== null && "id" in value ? String(value.id) : assert.fail("Missing timer")

layer(Postgres.layer, { timeout: "90 seconds" })("Installed timers", (it) => {
  it.effect("refuses a timer with no expiry or misfire policy", () =>
    inRuntime(Effect.gen(function*() {
      const { register, request, timer } = yield* reminders

      yield* register({ ...request, rule: timer.rule }).pipe(expectFailure({ _tag: "SchemaError" }))
    })))

  it.effect("registers a timer once for a repeated request", () =>
    inRuntime(Effect.gen(function*() {
      const { register, timer, instant } = yield* reminders

      const created = yield* register(timer)

      assert.containsSubset(created, { revision: 1, nextAt: instant })
      assert.deepEqual(yield* register(timer), created)
    })))

  it.effect("hides a timer from another owner", () =>
    inRuntime(Effect.gen(function*() {
      const { app, register, timer } = yield* reminders
      yield* register(timer)

      yield* jobs(app, randomUUID(), timer.key, { _tag: "InspectTimer", key: timer.key }).pipe(
        expectFailure({ _tag: "ServiceError", reason: "Denied" })
      )
    })))

  it.effect("replaces a timer once per revision", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, request, register, timer, instant } = yield* reminders
      yield* register(timer)
      const move = jobs(app, account, request.job, {
        _tag: "Replace",
        timer: { ...timer, rule: { kind: "once", at: instant + 10000 } },
        revision: 1
      })

      assert.containsSubset(yield* move, { revision: 2, nextAt: instant + 10000 })
      yield* move.pipe(expectFailure({ _tag: "ServiceError", reason: "Conflict" }))
    })))

  it.effect("fires a replaced timer once at its new time", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, request, register, timer, instant, claim } = yield* reminders
      yield* register(timer)
      yield* jobs(app, account, request.job, {
        _tag: "Replace",
        timer: { ...timer, rule: { kind: "once", at: instant + 10000 } },
        revision: 1
      })

      yield* TestClock.adjust("11 seconds")
      yield* tick(submitScheduled)
      assert.isNull(yield* claim)

      yield* TestClock.adjust("10 seconds")
      yield* Effect.all([tick(submitScheduled), tick(submitScheduled)], { concurrency: 2 })
      const reminder = yield* claim
      if (!reminder || reminder === true) return assert.fail("Expected one reminder")
      assert.containsSubset(reminder.schedule!, { revision: 2, scheduledAt: instant + 10000 })
      assert.isNull(yield* claim)

      // The dispatch callback fails with unknown, so expectFailure cannot type a pattern for trigger.
      assert.include(yield* Effect.flip(trigger(account, reminder.schedule!.id, randomUUID(), submitScheduled)), {
        _tag: "ScheduleError",
        reason: "Conflict"
      })
    })))

  it.effect("lets a running job register a timer through the worker route", () =>
    inRuntime(Effect.gen(function*() {
      const { request, register, timer, claim, post } = yield* reminders
      yield* register(timer)
      yield* TestClock.adjust("10 seconds")
      yield* tick(submitScheduled)
      const reminder = yield* claim
      if (!reminder || reminder === true) return assert.fail("Expected one reminder")

      const registered = yield* post({
        _tag: "Service",
        generation: reminder.generation,
        id: reminder.id,
        capability: "jobs.run",
        resource: request.job,
        payload: { _tag: "Register", timer: { ...timer, key: "cleanup", rule: { kind: "interval", everyMs: 60000 } } }
      })

      assert.strictEqual(registered.status, 200)
      assert.containsSubset(yield* Effect.promise(() => registered.json()), { value: { revision: 1 } })
    })))

  it.effect("fences a running reminder once its timer is cancelled", () =>
    inRuntime(Effect.gen(function*() {
      const { register, stop, timer, claim, poll } = yield* reminders
      yield* register(timer)
      yield* TestClock.adjust("10 seconds")
      yield* tick(submitScheduled)
      const reminder = yield* claim
      if (!reminder || reminder === true) return assert.fail("Expected one reminder")

      yield* stop(timer.key, 1)

      // poll is generic over its failure, so expectFailure cannot type its pattern here.
      const conflict = { _tag: "JobError", reason: "Conflict" }
      assert.containsSubset(
        yield* Effect.flip(poll({ _tag: "Renew", id: reminder.id, generation: reminder.generation })),
        conflict
      )
      assert.containsSubset(
        yield* Effect.flip(
          poll({ _tag: "Complete", output: { id: "cancelled" }, id: reminder.id, generation: reminder.generation })
        ),
        conflict
      )
    })))

  it.effect("catches an interval timer up once, at the latest missed slot", () =>
    inRuntime(Effect.gen(function*() {
      const { account, register, read, timer } = yield* reminders
      const cleanup = { ...timer, key: "cleanup", rule: { kind: "interval", everyMs: 60000 } }
      yield* register(cleanup)

      yield* TestClock.adjust("7 days")
      yield* tick(submitScheduled)

      const entries = yield* history(account, identified(yield* read(cleanup.key)))
      assert.lengthOf(entries, 1)
      assert.strictEqual(entries[0].scheduledAt, yield* Clock.currentTimeMillis)
    })))

  it.effect("skips a timer that expired before it could run", () =>
    inRuntime(Effect.gen(function*() {
      const { register, read, timer, claim } = yield* reminders
      const stale = {
        ...timer,
        key: "expired",
        rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 1000 },
        expiresAfterMs: 1000
      }
      yield* register(stale)

      yield* TestClock.adjust("3 seconds")
      yield* tick(submitScheduled)

      assert.containsSubset(yield* read(stale.key), { skipReason: "Expired", nextAt: null })
      assert.isNull(yield* claim)
    })))

  it.effect("keeps an owner's pause when the app replaces its timer", () =>
    inRuntime(Effect.gen(function*() {
      const { app, account, request, register, read, timer, claim } = yield* reminders
      const held = { ...timer, key: "held", rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 5000 } }
      const id = identified(yield* register(held))
      const paused = yield* change(account, id, 1, "pause")

      yield* jobs(app, account, request.job, { _tag: "Replace", timer: held, revision: paused.revision })

      assert.containsSubset(yield* read(held.key), { paused: true, revision: paused.revision + 1 })
      yield* TestClock.adjust("6 seconds")
      yield* tick(submitScheduled)
      assert.isEmpty(yield* history(account, id))
      assert.isNull(yield* claim)
    })))

  it.effect("stops a cancelled interval timer from firing again", () =>
    inRuntime(Effect.gen(function*() {
      const { register, stop, timer, claim } = yield* reminders
      const cleanup = { ...timer, key: "cleanup", rule: { kind: "interval", everyMs: 60000 } }
      yield* register(cleanup)

      yield* stop(cleanup.key, 1)
      yield* recoverInstalled()
      yield* TestClock.adjust("2 minutes")
      yield* tick(submitScheduled)

      assert.isNull(yield* claim)
    })))
})
