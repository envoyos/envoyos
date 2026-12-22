/**
 * Tests how worker claims are held, woken, rechecked and drained.
 */
import { assert, it } from "@effect/vitest"
import type { Lease } from "@envoyos/sdk/Jobs"
import { Clock, Deferred, Effect, Fiber, Stream } from "effect"
import { TestClock } from "effect/testing"

import { type Claim, workerDispatch } from "../../src/modules/workflows/Availability.ts"

const available = { capacity: 2, observed: 0 }

const lease: typeof Lease.Encoded = {
  owner: "00000000-0000-4000-8000-000000000001",
  installation: "00000000-0000-4000-8000-000000000002",
  id: "00000000-0000-4000-8000-000000000003",
  generation: 1,
  job: "notes.sync",
  version: 1,
  input: {},
  deadline: 3600000,
  traceId: null,
  parentSpanId: null,
  installationRevision: 1,
  restoreGeneration: 1
}

// Each check answers from the list in turn and then keeps answering with the last entry.
const answers = (...replies: ReadonlyArray<{ assignments: ReadonlyArray<typeof Lease.Encoded>; next?: number }>) => {
  const checks: Array<number> = []
  const check = Effect.gen(function*() {
    checks.push(yield* Clock.currentTimeMillis)
    const reply = replies[Math.min(checks.length, replies.length) - 1]

    return { assignments: reply.assignments, next: reply.next }
  })

  return { checks, check }
}

// Records when each keepalive pulse and the final claim leave the stream.
const timeline = (claim: Claim | Stream.Stream<Claim | undefined> | undefined) =>
  Stream.isStream(claim)
    ? claim.pipe(
      Stream.mapEffect((item) => Effect.map(Clock.currentTimeMillis, (at) => ({ at, item }))),
      Stream.runCollect
    )
    : Effect.die("Expected a held claim")

it.effect("answers at once when the first check finds work", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    const { checks, check } = answers({ assignments: [lease] })

    const claim = yield* workers.poll("notes", "one", available, check)

    assert.deepStrictEqual(claim, { generation: 0, assignments: [lease] })
    assert.deepStrictEqual(checks, [0])
  }))

it.effect("holds an empty claim until the hold ends", () =>
  Effect.gen(function*() {
    const workers = workerDispatch({ hold: 240000 })
    const { checks, check } = answers({ assignments: [] })

    const held = yield* Effect.forkChild(Effect.flatMap(workers.poll("notes", "one", available, check), timeline))
    yield* TestClock.adjust("239999 millis")

    assert.isUndefined(held.pollUnsafe())

    yield* TestClock.adjust("1 millis")
    const events = yield* Fiber.join(held)

    assert.deepStrictEqual(checks, [0])
    assert.deepStrictEqual(
      events.filter(({ item }) => item === undefined).map(({ at }) => at),
      [0, 20000, 40000, 60000, 80000, 100000, 120000, 140000, 160000, 180000, 200000, 220000]
    )
    assert.deepStrictEqual(events.at(-1), { at: 240000, item: { generation: 0, assignments: [] } })
  }))

it.effect("rechecks on wake and hands out work", () =>
  Effect.gen(function*() {
    const workers = workerDispatch({ hold: 240000 })
    const { checks, check } = answers({ assignments: [] }, { assignments: [lease] })

    const held = yield* Effect.forkChild(Effect.flatMap(workers.poll("notes", "one", available, check), timeline))
    yield* TestClock.adjust("50 seconds")
    yield* workers.wake("notes")
    const events = yield* Fiber.join(held)

    assert.deepStrictEqual(checks, [0, 50000])
    assert.deepStrictEqual(events.at(-1), { at: 50000, item: { generation: 1, assignments: [lease] } })
  }))

it.effect("rechecks at a due time inside the hold and ignores one beyond it", () =>
  Effect.gen(function*() {
    const workers = workerDispatch({ hold: 240000 })
    const soon = answers({ assignments: [], next: 13000 }, { assignments: [], next: 300000 })
    const late = answers({ assignments: [], next: 300000 })

    const first = yield* Effect.forkChild(Effect.flatMap(workers.poll("notes", "one", available, soon.check), timeline))
    const second = yield* Effect.forkChild(
      Effect.flatMap(workers.poll("drive", "one", available, late.check), timeline)
    )
    yield* TestClock.adjust("240 seconds")

    assert.deepStrictEqual((yield* Fiber.join(first)).at(-1), { at: 240000, item: { generation: 0, assignments: [] } })
    assert.deepStrictEqual((yield* Fiber.join(second)).at(-1), { at: 240000, item: { generation: 0, assignments: [] } })
    assert.deepStrictEqual(soon.checks, [0, 13000])
    assert.deepStrictEqual(late.checks, [0])
  }))

it.effect("checks again when a notification lands during the check", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    let checks = 0
    const check = Effect.gen(function*() {
      checks++
      if (checks === 1) yield* workers.wake("notes")

      return { assignments: checks === 1 ? [] : [lease], next: undefined }
    })

    const events = yield* timeline(yield* workers.poll("notes", "one", available, check))

    assert.strictEqual(checks, 2)
    assert.deepStrictEqual(events.at(-1), { at: 0, item: { generation: 1, assignments: [lease] } })
  }))

it.effect("wakes only the waiters of one app and refuses a second wait for the same worker", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    const notes = answers({ assignments: [] }, { assignments: [lease] })
    const drive = answers({ assignments: [] })

    const parked = yield* Effect.forkChild(
      Effect.flatMap(workers.poll("notes", "one", available, notes.check), timeline)
    )
    const other = yield* Effect.forkChild(
      Effect.flatMap(workers.poll("drive", "one", available, drive.check), timeline)
    )
    yield* TestClock.adjust(0)

    assert.isUndefined(yield* workers.poll("notes", "one", available, Effect.die("duplicate wait")))

    yield* workers.wake("notes")
    yield* TestClock.adjust(0)

    assert.deepStrictEqual((yield* Fiber.join(parked)).at(-1)?.item, { generation: 1, assignments: [lease] })
    assert.isUndefined(other.pollUnsafe())
    assert.deepStrictEqual(drive.checks, [0])

    yield* workers.close
    assert.deepStrictEqual((yield* Fiber.join(other)).at(-1)?.item, { generation: 1, assignments: [] })
  }))

it.effect("frees the wait slot when the client goes away and answers parked claims when draining", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    const { check } = answers({ assignments: [] })

    const abandoned = yield* Effect.forkChild(Effect.flatMap(workers.poll("notes", "one", available, check), timeline))
    yield* TestClock.adjust("1 seconds")
    yield* Fiber.interrupt(abandoned)

    const parked = yield* Effect.forkChild(Effect.flatMap(workers.poll("notes", "one", available, check), timeline))
    yield* TestClock.adjust("1 seconds")
    yield* workers.close

    assert.deepStrictEqual((yield* Fiber.join(parked)).at(-1), { at: 2000, item: { generation: 1, assignments: [] } })
    assert.isUndefined(yield* workers.poll("notes", "one", available, check))
  }))

it.effect("keeps a claim turn free for another app when one installation fills its wait limit", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    const entered = yield* Deferred.make<void>()
    const release = yield* Deferred.make<void>()
    const blocked = Deferred.succeed(entered, undefined).pipe(
      Effect.andThen(Deferred.await(release)),
      Effect.as(null)
    )
    const first = yield* Effect.forkChild(workers.poll("notes", "one", available, blocked))
    yield* Deferred.await(entered)
    const queued = yield* Effect.forEach(
      ["two", "three", "four"],
      (id) => Effect.forkChild(workers.poll("notes", id, available, Effect.die("concurrent claim")))
    )
    yield* TestClock.adjust(1)
    assert.isUndefined(yield* workers.poll("notes", "five", available, Effect.die("over capacity")))

    const other = yield* workers.poll("drive", "one", available, Effect.succeed({ assignments: [lease], next: 0 }))
    assert.isDefined(other)
    yield* workers.close
    yield* Deferred.succeed(release, undefined)
    for (const fiber of [first, ...queued]) assert.isDefined(yield* Fiber.join(fiber))
  }))
