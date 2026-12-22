import { assert } from "@effect/vitest"
import { type OwnerId, RunId } from "@envoyos/sdk/Identifiers"
import type { Command, JournalAction, Lease, Submission } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { signal } from "@envoyos/workflows/Approvals"
import { inspectJournal, resolveJournal } from "@envoyos/workflows/Journal"
import { recoverInstalled } from "@envoyos/workflows/leases/Recovery"
import { retry } from "@envoyos/workflows/Runs"
import { Clock, Effect, Result, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

type Operation = typeof Command.Encoded["operation"]

export const exerciseJournal = Effect.fnUntraced(function*<E, R, F, S>(
  account: OwnerId,
  app: string,
  original: typeof Submission.Type,
  poll: (operation: Operation) => Effect.Effect<typeof Lease.Encoded | true | null, E, R>,
  post: (operation: Operation) => Effect.Effect<Response, F, S>
) {
  const request = { ...original, job: "document.export", key: randomUUID() }
  const deliver = { _tag: "Deliver", revision: 1, owner: account, request } as const
  const json = Effect.fnUntraced(function*(operation: Operation) {
    const reply = yield* post(operation)
    assert.strictEqual(reply.status, 200)
    return yield* Effect.promise(() => reply.json())
  })

  assert.strictEqual((yield* post({ ...deliver, revision: 2 })).status, 409)
  assert.strictEqual((yield* post({ ...deliver, request: original })).status, 403)
  const id = yield* Schema.decodeUnknownEffect(RunId)(yield* json(deliver)).pipe(Effect.orDie)
  assert.strictEqual(yield* json(deliver), id)
  assert.strictEqual((yield* post({ ...deliver, request: { ...request, input: { title: "changed" } } })).status, 409)

  const claim = poll({ _tag: "Claim" })
  const assignment = yield* claim
  if (!assignment || assignment === true) return assert.fail("Expected delivery")
  assert.containsSubset(assignment, { id, installation: app, owner: account, restoreGeneration: 1, generation: 1 })

  const step = (
    generation: number,
    action: typeof JournalAction.Type
  ) => ({ _tag: "Journal", id, generation, action } as const)
  const batch = { _tag: "Begin", name: "batch.1", mode: "safe", digest: "a".repeat(64) } as const
  const commit = { _tag: "Commit", name: batch.name, result: { cursor: 10 } } as const

  assert.containsSubset(yield* json(step(1, batch)), { _tag: "Execute" })
  yield* json(step(1, commit))
  assert.deepEqual(yield* json(step(1, commit)), { _tag: "Recorded", result: { cursor: 10 } })
  assert.strictEqual((yield* post(step(1, { ...commit, result: 11 }))).status, 409)
  assert.strictEqual((yield* post(step(1, { ...batch, digest: "c".repeat(64) }))).status, 409)

  const delay = { _tag: "Delay", name: "later", until: (yield* Clock.currentTimeMillis) + 10000 } as const
  assert.deepEqual(yield* json(step(1, delay)), { _tag: "Suspended" })
  assert.isNull(yield* claim)
  yield* TestClock.adjust("10 seconds")
  assert.containsSubset(yield* claim, { id, generation: 2 })
  assert.strictEqual((yield* post(step(1, commit))).status, 409)
  assert.deepEqual(yield* json(step(2, batch)), { _tag: "Recorded", result: { cursor: 10 } })
  yield* json(step(2, delay))

  const send = { ...batch, name: "notify", mode: "external" } as const
  const issued = yield* json(step(2, send))

  // A worker that lost the reply asks again in the same generation and must get the same key back.
  assert.deepEqual(yield* json(step(2, send)), issued)
  assert.containsSubset((yield* inspectJournal(account, id)).steps.find((item) => item.name === send.name), {
    state: "started",
    attempts: 1
  })

  yield* TestClock.adjust("46 seconds")
  yield* recoverInstalled()
  assert.isNull(yield* claim)
  assert.containsSubset(yield* inspectJournal(account, id), { status: "reconciling", canResume: true })
  yield* signal(id, account, 2, "absent").pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
  yield* resolveJournal(randomUUID(), id, 2, "retry").pipe(expectFailure({ _tag: "JobError", reason: "Missing" }))
  yield* resolveJournal(account, id, 1, "retry").pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))

  const resolve = Effect.result(resolveJournal(account, id, 2, "confirm"))
  const decisions = yield* Effect.all([resolve, resolve], { concurrency: 2 })
  assert.lengthOf(decisions.filter(Result.isSuccess), 1)
  assert.containsSubset(yield* claim, { id, generation: 3 })
  assert.deepEqual(yield* json(step(3, send)), { _tag: "Recorded", result: null })

  const keyed = { ...batch, name: "index", mode: "deduplicated" } as const
  const first = yield* json(step(3, keyed))
  yield* json(step(3, { _tag: "Stop", name: "index", reason: "retryable" }))
  yield* TestClock.adjust("6 seconds")
  assert.containsSubset(yield* claim, { id, generation: 4 })
  assert.deepEqual(yield* json(step(4, keyed)), first)
  yield* json(step(4, { _tag: "Stop", name: "index", reason: "retryable" }))
  assert.strictEqual((yield* inspectJournal(account, id)).status, "failed")
  yield* retry(id, randomUUID()).pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))

  const delayed = String(yield* json({ ...deliver, request: { ...request, key: randomUUID() } }))
  const wait = { ...delay, until: (yield* Clock.currentTimeMillis) + 10000 }
  const timer = (generation: number) => ({ ...step(generation, wait), id: delayed })
  assert.containsSubset(yield* claim, { id: delayed, generation: 1 })
  assert.deepEqual(yield* json(timer(1)), { _tag: "Suspended" })
  yield* TestClock.adjust("10 seconds")
  assert.containsSubset(yield* claim, { id: delayed, generation: 2 })
  yield* TestClock.adjust("46 seconds")
  yield* recoverInstalled()
  yield* TestClock.adjust("6 seconds")
  assert.containsSubset(yield* claim, { id: delayed, generation: 3 })
  assert.deepEqual(yield* json(timer(3)), { _tag: "Recorded", result: null })
  yield* poll({ _tag: "Complete", id: delayed, generation: 3, output: { id: delayed } })
})
