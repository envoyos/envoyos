import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { Archive } from "../../../src/archive/Archive.ts"
import type { CaptureRecord } from "../../../src/background/Queue.ts"
import { opened } from "../../utils/Records.ts"
import { freshArchive } from "../../utils/TestStores.ts"

const at = (minute: number) => Date.UTC(2026, 11, 9, 10, minute)
const urlsOf = (records: ReadonlyArray<CaptureRecord>) => records.map((record) => record.kind === "nav" && record.url)

describe("Archive", () => {
  it.effect("records of one millisecond over pages of two: each once, in order", () =>
    Effect.gen(function*() {
      const archive = yield* Archive
      yield* archive.add([opened("https://x.com/1"), opened("https://x.com/2"), opened("https://x.com/3")], false)

      const first = yield* archive.page({ from: 0, to: at(60), viewerId: null, after: null, limit: 2 })
      const second = yield* archive.page({ from: 0, to: at(60), viewerId: null, after: first.next, limit: 2 })

      assert.deepStrictEqual(
        [urlsOf(first.records), urlsOf(second.records), second.next],
        [["https://x.com/1", "https://x.com/2"], ["https://x.com/3"], null]
      )
    }).pipe(Effect.provide(freshArchive())))

  it.effect("a range and an account: only that account's records in it", () =>
    Effect.gen(function*() {
      const archive = yield* Archive
      yield* archive.add([
        { ...opened("https://x.com/early"), capturedAt: at(1) },
        { ...opened("https://x.com/mine"), capturedAt: at(5) },
        { ...opened("https://x.com/other", "7"), capturedAt: at(6) },
        { ...opened("https://x.com/late"), capturedAt: at(30) }
      ], false)

      const page = yield* archive.page({ from: at(2), to: at(20), viewerId: "42", after: null, limit: 100 })

      assert.deepStrictEqual(urlsOf(page.records), ["https://x.com/mine"])
    }).pipe(Effect.provide(freshArchive())))

  it.effect("pruned: older records go, pinned ones and newer ones stay", () =>
    Effect.gen(function*() {
      const archive = yield* Archive
      yield* archive.add([{ ...opened("https://x.com/old"), capturedAt: at(1) }], false)
      yield* archive.add([{ ...opened("https://x.com/offline"), capturedAt: at(2) }], true)
      yield* archive.add([{ ...opened("https://x.com/new"), capturedAt: at(10) }], false)

      const dropped = yield* archive.prune(at(5))
      const page = yield* archive.page({ from: 0, to: at(60), viewerId: null, after: null, limit: 100 })

      assert.deepStrictEqual(
        [dropped, urlsOf(page.records), (yield* archive.totals).records],
        [1, ["https://x.com/offline", "https://x.com/new"], 2]
      )
    }).pipe(Effect.provide(freshArchive())))

  it.effect("cleared: nothing kept, pinned or not", () =>
    Effect.gen(function*() {
      const archive = yield* Archive
      yield* archive.add([opened("https://x.com/1")], true)

      yield* archive.clear

      assert.deepStrictEqual(yield* archive.totals, { records: 0, bytes: 0 })
    }).pipe(Effect.provide(freshArchive())))
})
