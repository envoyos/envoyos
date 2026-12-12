import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { Queue } from "../../../src/background/Queue.ts"
import { opened } from "../../utils/Records.ts"
import { freshQueue } from "../../utils/TestQueue.ts"

const LIMITS = { records: 100, bytes: 1_000_000 }

describe("Queue", () => {
  it.effect("records queued: one batch with all of them, under their connection", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1"), opened("https://x.com/2")])

      const batch = yield* queue.next(LIMITS)

      assert.deepStrictEqual(
        [batch?.connection, batch?.records.map((record) => record.kind === "nav" && record.url)],
        ["a", ["https://x.com/1", "https://x.com/2"]]
      )
    }).pipe(Effect.provide(freshQueue())))

  it.effect("a batch formed and not yet uploaded: the same batch, with its id, again", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1")])
      const first = yield* queue.next(LIMITS)
      yield* queue.add("a", [opened("https://x.com/2")])

      const again = yield* queue.next(LIMITS)

      assert.deepStrictEqual(again, first)
    }).pipe(Effect.provide(freshQueue())))

  it.effect("a batch uploaded: its records leave the queue", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1")])
      const batch = yield* queue.next(LIMITS)

      yield* queue.complete(batch!.batchId)

      assert.deepStrictEqual([yield* queue.next(LIMITS), (yield* queue.totals).records], [undefined, 0])
    }).pipe(Effect.provide(freshQueue())))

  it.effect("a batch released: its records form a new batch, with a new id", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1"), opened("https://x.com/2")])
      const first = yield* queue.next(LIMITS)

      yield* queue.release(first!.batchId)
      const smaller = yield* queue.next({ ...LIMITS, records: 1 })

      assert.notStrictEqual(smaller?.batchId, first?.batchId)
      assert.strictEqual(smaller?.records.length, 1)
    }).pipe(Effect.provide(freshQueue())))

  it.effect("records under two connections: a batch holds only the oldest connection's", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("old", [opened("https://x.com/1")])
      yield* queue.add("new", [opened("https://x.com/2")])
      yield* queue.add("old", [opened("https://x.com/3")])

      const batch = yield* queue.next(LIMITS)

      assert.deepStrictEqual(
        [batch?.connection, batch?.records.map((record) => record.kind === "nav" && record.url)],
        ["old", ["https://x.com/1", "https://x.com/3"]]
      )
    }).pipe(Effect.provide(freshQueue())))

  it.effect("more records than a batch takes: up to its limit", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1"), opened("https://x.com/2"), opened("https://x.com/3")])

      const batch = yield* queue.next({ ...LIMITS, records: 2 })

      assert.strictEqual(batch?.records.length, 2)
    }).pipe(Effect.provide(freshQueue())))

  it.effect("a queue over its limit: the oldest records go, counted", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      const record = opened("https://x.com/1")
      const size = JSON.stringify(record).length
      yield* queue.add("a", [record, opened("https://x.com/2"), opened("https://x.com/3")])

      const dropped = yield* queue.trim(size * 2)
      const batch = yield* queue.next(LIMITS)

      assert.strictEqual(dropped, 1)
      assert.deepStrictEqual(
        { records: (yield* queue.totals).records, droppedOldest: (yield* queue.totals).droppedOldest },
        { records: 2, droppedOldest: 1 }
      )
      assert.deepStrictEqual(batch?.records.map((queued) => queued.kind === "nav" && queued.url), [
        "https://x.com/2",
        "https://x.com/3"
      ])
    }).pipe(Effect.provide(freshQueue())))

  it.effect("a queue over its limit with a batch formed: the batch's records stay", () =>
    Effect.gen(function*() {
      const queue = yield* Queue
      yield* queue.add("a", [opened("https://x.com/1")])
      const batch = yield* queue.next(LIMITS)

      const dropped = yield* queue.trim(0)

      assert.strictEqual(dropped, 0)
      assert.deepStrictEqual(yield* queue.next(LIMITS), batch)
    }).pipe(Effect.provide(freshQueue())))
})
