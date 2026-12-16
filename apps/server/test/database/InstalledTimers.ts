import { assert } from "@effect/vitest"
import type { Assignment, Command, Submission } from "@envoyos/sdk/Jobs"
import { recoverInstalled } from "@envoyos/workflows/Leases"
import { submitScheduled } from "@envoyos/workflows/Runs"
import { history, tick, trigger } from "@envoyos/workflows/Schedules"
import { Clock, Effect } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { jobs } from "../../src/modules/workflows/Jobs.ts"

type Operation = typeof Command.Type["operation"]

export const exerciseTimers = Effect.fnUntraced(function*<E, R, F, S>(
  account: string,
  app: string,
  request: typeof Submission.Type,
  poll: (operation: Operation) => Effect.Effect<typeof Assignment.Type | true | null, E, R>,
  post: (operation: Operation) => Effect.Effect<Response, F, S>
) {
  const claim = poll({ _tag: "Claim" })
  const instant = (yield* Clock.currentTimeMillis) + 10000
  const timer = {
    ...request,
    key: "reminder:note",
    rule: { kind: "once", at: instant },
    expiresAfterMs: 60000,
    misfire: "catch_up_once"
  }
  const unsafe = { ...request, rule: timer.rule }
  yield* Effect.flip(jobs(app, account, request.job, { _tag: "Register", timer: unsafe }))
  const register = jobs(app, account, request.job, { _tag: "Register", timer })
  const created = yield* register
  assert.containsSubset(created, { revision: 1, nextAt: instant })
  assert.deepEqual(yield* register, created)
  yield* Effect.flip(jobs(app, randomUUID(), timer.key, { _tag: "InspectTimer", key: timer.key }))
  const move = jobs(app, account, request.job, {
    _tag: "Replace",
    timer: { ...timer, rule: { kind: "once", at: instant + 10000 } },
    revision: 1
  })
  assert.containsSubset(yield* move, { revision: 2, nextAt: instant + 10000 })
  assert.containsSubset(yield* Effect.flip(move), { reason: "Conflict" })
  yield* TestClock.adjust("11 seconds")
  yield* tick(submitScheduled)
  assert.isNull(yield* claim)
  yield* TestClock.adjust("10 seconds")
  yield* Effect.all([tick(submitScheduled), tick(submitScheduled)], { concurrency: 2 })
  const reminder = yield* claim
  if (!reminder || reminder === true) return assert.fail("Expected one reminder")
  assert.containsSubset(reminder.schedule!, { revision: 2, scheduledAt: instant + 10000 })
  yield* Effect.flip(trigger(account, reminder.schedule!.id, randomUUID(), submitScheduled))
  const cleanup = { ...timer, key: "cleanup", rule: { kind: "interval", everyMs: 60000 } }
  const registered = yield* post({
    _tag: "Service",
    generation: reminder.generation,
    id: reminder.id,
    capability: "jobs.run",
    resource: request.job,
    payload: { _tag: "Register", timer: cleanup }
  })
  assert.strictEqual(registered.status, 200)
  assert.containsSubset(yield* Effect.promise(() => registered.json()), { value: { revision: 1 } })
  const stop = (key: string, revision: number) => jobs(app, account, key, { _tag: "CancelTimer", key, revision })
  yield* stop(timer.key, 2)
  yield* Effect.flip(poll({ _tag: "Renew", id: reminder.id, generation: reminder.generation }))
  yield* Effect.flip(
    poll({ _tag: "Complete", output: { id: "cancelled" }, id: reminder.id, generation: reminder.generation })
  )
  yield* recoverInstalled()
  yield* TestClock.adjust("7 days")
  yield* tick(submitScheduled)
  const active = yield* jobs(app, account, cleanup.key, { _tag: "InspectTimer", key: cleanup.key })
  if (typeof active !== "object" || active === null || !("id" in active)) return assert.fail("Missing cleanup timer")
  const [entry] = yield* history(account, String(active.id))
  assert.strictEqual(entry.scheduledAt, yield* Clock.currentTimeMillis)
  yield* stop(cleanup.key, 1)
  assert.isNull(yield* claim)
  const stale = {
    ...timer,
    key: "expired",
    rule: { kind: "once", at: (yield* Clock.currentTimeMillis) + 1000 },
    expiresAfterMs: 1000
  }
  yield* jobs(app, account, request.job, { _tag: "Register", timer: stale })
  yield* TestClock.adjust("3 seconds")
  yield* tick(submitScheduled)
  assert.containsSubset(yield* jobs(app, account, stale.key, { _tag: "InspectTimer", key: stale.key }), {
    skipReason: "Expired",
    nextAt: null
  })
  assert.isNull(yield* claim)
})
