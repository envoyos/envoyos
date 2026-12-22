/**
 * Outbox delivery and the step journal that lets an installed job resume without repeating an effect.
 */
import { assert, describe, layer } from "@effect/vitest"
import { RunId } from "@envoyos/sdk/Identifiers"
import type { JournalAction } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { signal } from "@envoyos/workflows/Approvals"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { retry } from "@envoyos/workflows/Runs"
import { Clock, Effect, Result, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { documentRequest, installedWorker, type Operation, seedNotes } from "../fixtures/InstalledWorker.ts"
import { Postgres } from "../setup/Postgres.ts"

const inRuntime = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.flatMap(Postgres, ({ runtime }) => Effect.provide(effect, runtime))

const batch = { _tag: "Begin", name: "batch.1", mode: "safe", digest: "a".repeat(64) } as const
const commit = { _tag: "Commit", name: batch.name, result: { cursor: 10 } } as const
const send = { ...batch, name: "notify", mode: "external" } as const
const keyed = { ...batch, name: "index", mode: "deduplicated" } as const

// A Notes worker that delivers `document.export` through the outbox.
const outbox = Effect.gen(function*() {
  const seeded = yield* seedNotes()
  const worker = yield* installedWorker(seeded.installation, seeded.token)
  const account = seeded.actor.id
  const request = { ...documentRequest(), job: "document.export" }
  const deliver = { _tag: "Deliver", revision: 1, owner: account, request } as const
  const json = Effect.fnUntraced(function*(operation: Operation) {
    const reply = yield* worker.post(operation)
    assert.strictEqual(reply.status, 200)

    return yield* Effect.promise(() => reply.json())
  })

  return { ...seeded, ...worker, app: seeded.installation.id, account, request, deliver, json }
})

// A delivered run claimed by the worker, with a helper that journals one action for a generation.
const claimed = Effect.gen(function*() {
  const context = yield* outbox
  const id = yield* Schema.decodeUnknownEffect(RunId)(yield* context.json(context.deliver)).pipe(Effect.orDie)
  const assignment = yield* context.claim
  if (!assignment || assignment === true) return yield* Effect.die("Expected delivery")
  const step = (generation: number, action: typeof JournalAction.Type) =>
    ({ _tag: "Journal", id, generation, action }) as const

  return { ...context, id, assignment, step }
})

// The run after its external step started and the lease expired, so only the owner can say what happened.
const uncertain = Effect.gen(function*() {
  const context = yield* claimed
  const { json, step } = context
  yield* json(step(1, send))

  yield* TestClock.adjust("46 seconds")
  yield* recoverInstalled()

  return context
})

layer(Postgres.layer, { timeout: "90 seconds" })("Installed journal", (it) => {
  describe("outbox delivery", () => {
    it.effect("refuses a delivery for another installation revision", () =>
      inRuntime(Effect.gen(function*() {
        const { post, deliver } = yield* outbox

        assert.strictEqual((yield* post({ ...deliver, revision: 2 })).status, 409)
      })))

    it.effect("refuses a delivery of a job that does not use the outbox", () =>
      inRuntime(Effect.gen(function*() {
        const { post, deliver } = yield* outbox

        assert.strictEqual((yield* post({ ...deliver, request: documentRequest() })).status, 403)
      })))

    it.effect("returns the same run for a repeated delivery and refuses changed input", () =>
      inRuntime(Effect.gen(function*() {
        const { post, json, deliver, request } = yield* outbox
        const id = yield* json(deliver)

        assert.strictEqual(yield* json(deliver), id)
        assert.strictEqual(
          (yield* post({ ...deliver, request: { ...request, input: { title: "changed" } } })).status,
          409
        )
      })))

    it.effect("hands a delivered run to the worker for its owner", () =>
      inRuntime(Effect.gen(function*() {
        const { app, account, id, assignment } = yield* claimed

        assert.containsSubset(assignment, {
          id,
          installation: app,
          owner: account,
          restoreGeneration: 1,
          generation: 1
        })
      })))
  })

  describe("safe steps", () => {
    it.effect("records a committed step once and replays its result", () =>
      inRuntime(Effect.gen(function*() {
        const { json, step } = yield* claimed

        assert.containsSubset(yield* json(step(1, batch)), { _tag: "Execute" })
        yield* json(step(1, commit))

        assert.deepEqual(yield* json(step(1, commit)), { _tag: "Recorded", result: { cursor: 10 } })
      })))

    it.effect("refuses a recorded step with another result or digest", () =>
      inRuntime(Effect.gen(function*() {
        const { post, json, step } = yield* claimed
        yield* json(step(1, batch))
        yield* json(step(1, commit))

        assert.strictEqual((yield* post(step(1, { ...commit, result: 11 }))).status, 409)
        assert.strictEqual((yield* post(step(1, { ...batch, digest: "c".repeat(64) }))).status, 409)
      })))

    it.effect("suspends a run on a delay and resumes it in the next generation with its recorded steps", () =>
      inRuntime(Effect.gen(function*() {
        const { id, post, json, step, claim } = yield* claimed
        yield* json(step(1, batch))
        yield* json(step(1, commit))
        const delay = { _tag: "Delay", name: "later", until: (yield* Clock.currentTimeMillis) + 10000 } as const

        assert.deepEqual(yield* json(step(1, delay)), { _tag: "Suspended" })
        assert.isNull(yield* claim)

        yield* TestClock.adjust("10 seconds")
        assert.containsSubset(yield* claim, { id, generation: 2 })
        assert.strictEqual((yield* post(step(1, commit))).status, 409)
        assert.deepEqual(yield* json(step(2, batch)), { _tag: "Recorded", result: { cursor: 10 } })
      })))
  })

  describe("external steps", () => {
    it.effect("returns the same key when a worker repeats an external step in one generation", () =>
      inRuntime(Effect.gen(function*() {
        const { id, account, json, step } = yield* claimed
        const issued = yield* json(step(1, send))

        // A worker that lost the reply asks again and must get the same key back.
        assert.deepEqual(yield* json(step(1, send)), issued)
        assert.containsSubset((yield* inspectJournal(account, id)).steps.find((item) => item.name === send.name), {
          state: "started",
          attempts: 1
        })
      })))

    it.effect("waits for the owner when a lease expires during an external step", () =>
      inRuntime(Effect.gen(function*() {
        const { id, account, claim } = yield* uncertain

        assert.isNull(yield* claim)
        assert.containsSubset(yield* inspectJournal(account, id), { status: "reconciling", canResume: true })
        yield* signal(id, account, 1, "absent").pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
      })))

    it.effect("refuses a journal decision from another owner or for an older generation", () =>
      inRuntime(Effect.gen(function*() {
        const { id, account } = yield* uncertain

        yield* resolveJournal(randomUUID(), id, 1, "retry").pipe(expectFailure({ _tag: "JobError", reason: "Missing" }))
        yield* resolveJournal(account, id, 0, "retry").pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
      })))

    it.effect("accepts one of two racing confirmations and records the external step", () =>
      inRuntime(Effect.gen(function*() {
        const { id, account, claim, json, step } = yield* uncertain
        const resolve = Effect.result(resolveJournal(account, id, 1, "confirm"))

        const decisions = yield* Effect.all([resolve, resolve], { concurrency: 2 })

        assert.lengthOf(decisions.filter(Result.isSuccess), 1)
        assert.containsSubset(yield* claim, { id, generation: 2 })
        assert.deepEqual(yield* json(step(2, send)), { _tag: "Recorded", result: null })
      })))
  })

  it.effect("reuses a deduplicated step's key on retry and fails the run after its last attempt", () =>
    inRuntime(Effect.gen(function*() {
      const { id, account, claim, json, step } = yield* claimed
      const first = yield* json(step(1, keyed))

      yield* json(step(1, { _tag: "Stop", name: keyed.name, reason: "retryable" }))
      yield* TestClock.adjust("6 seconds")
      assert.containsSubset(yield* claim, { id, generation: 2 })
      assert.deepEqual(yield* json(step(2, keyed)), first)
      yield* json(step(2, { _tag: "Stop", name: keyed.name, reason: "retryable" }))

      assert.strictEqual((yield* inspectJournal(account, id)).status, "failed")
      yield* retry(id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
    })))

  it.effect("finishes a delay whose lease lapsed after it resumed", () =>
    inRuntime(Effect.gen(function*() {
      const { id, claim, poll, json, step } = yield* claimed
      const wait = { _tag: "Delay", name: "later", until: (yield* Clock.currentTimeMillis) + 10000 } as const
      assert.deepEqual(yield* json(step(1, wait)), { _tag: "Suspended" })
      yield* TestClock.adjust("10 seconds")
      assert.containsSubset(yield* claim, { id, generation: 2 })

      yield* TestClock.adjust("46 seconds")
      yield* recoverInstalled()
      yield* TestClock.adjust("6 seconds")

      assert.containsSubset(yield* claim, { id, generation: 3 })
      assert.deepEqual(yield* json(step(3, wait)), { _tag: "Recorded", result: null })
      yield* poll({ _tag: "Complete", id, generation: 3, output: { id } })
    })))
})
