import { assert, it } from "@effect/vitest"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"

import { workerDispatch } from "../../src/modules/workflows/Availability.ts"

const available = { capacity: 2, observed: 0 }

it.effect("checks committed work before parking and cannot lose a notification during the check", () =>
  Effect.gen(function*() {
    const workers = workerDispatch()
    let checked = false
    yield* workers.wake("notes")
    const early = yield* workers.poll(
      "notes",
      "one",
      available,
      Effect.sync(() => {
        checked = true
        return { assignments: [], next: 0 }
      })
    )

    assert.isTrue(checked)
    assert.deepEqual(early?.assignments, [])

    const during = yield* workers.poll("notes", "one", available, workers.wake("notes").pipe(Effect.as(null)))

    assert.strictEqual(during?.generation, 1)

    const notesChecked = yield* Deferred.make<void>()
    const driveChecked = yield* Deferred.make<void>()
    const notes = yield* Effect.forkChild(
      workers.poll("notes", "two", available, Deferred.succeed(notesChecked, undefined).pipe(Effect.as(null)))
    )
    const drive = yield* Effect.forkChild(
      workers.poll("drive", "two", available, Deferred.succeed(driveChecked, undefined).pipe(Effect.as(null)))
    )
    yield* Deferred.await(notesChecked)
    yield* Deferred.await(driveChecked)

    assert.isUndefined(yield* workers.poll("notes", "two", available, Effect.die("duplicate wait")))

    yield* workers.wake("notes")
    yield* TestClock.adjust(0)

    assert.isDefined(notes.pollUnsafe())
    assert.isUndefined(drive.pollUnsafe())
    assert.strictEqual((yield* Fiber.join(notes))?.generation, 1)

    yield* workers.wake("drive")

    assert.strictEqual((yield* Fiber.join(drive))?.generation, 1)
  }))

it.effect("reconciles dropped hints, wakes for deadlines and removes interrupted or draining waiters", () =>
  Effect.gen(function*() {
    const workers = workerDispatch(12000)
    const wait = workers.poll("notes", "one", available, Effect.succeed(null))
    const lost = yield* Effect.forkChild(wait)
    yield* TestClock.adjust(11999)
    assert.isUndefined(lost.pollUnsafe())
    yield* TestClock.adjust(1)
    assert.strictEqual((yield* Fiber.join(lost))?.generation, 0)

    const retry = yield* Effect.forkChild(workers.poll(
      "notes",
      "one",
      available,
      Effect.succeed({
        assignments: [],
        next: 13000
      })
    ))
    yield* TestClock.adjust(1000)
    assert.deepEqual((yield* Fiber.join(retry))?.assignments, [])

    const waiting = yield* Effect.forkChild(wait)
    yield* TestClock.adjust(1)
    yield* Fiber.interrupt(waiting)

    const pending = yield* Effect.forkChild(wait)
    yield* TestClock.adjust(1)
    yield* workers.close
    assert.isDefined(yield* Fiber.join(pending))
    assert.isUndefined(yield* wait)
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

    const other = yield* workers.poll("drive", "one", available, Effect.succeed({ assignments: [], next: 0 }))
    assert.isDefined(other)
    yield* workers.close
    yield* Deferred.succeed(release, undefined)
    for (const fiber of [first, ...queued]) assert.isDefined(yield* Fiber.join(fiber))
  }))
