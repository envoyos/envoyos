// The counts the popup shows, kept in IndexedDB as records arrive: per X account and per minute, with each post,
// person, article, medium, notification and search counted once a day per account. Independent of the queue and the
// archive, so the numbers stay right whether records upload, stay local or neither.
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import {
  addCounts,
  type Counts,
  type DistinctKind,
  type MinuteCounts,
  NO_COUNTS,
  type Viewer
} from "../shared/Counts.ts"
import { dayOf } from "../shared/Day.ts"
import { committed, openDatabase, result } from "../shared/IndexedDb.ts"
import { contentsOf } from "./Contents.ts"
import type { CaptureRecord } from "./Queue.ts"

interface MinuteRow extends MinuteCounts {
  readonly key: string
}

// Rows written before avatars were kept have no `avatarUrl`.
interface ViewerRow {
  readonly viewerId: string
  readonly handle: string
  readonly avatarUrl?: string | null
}

const MINUTES = "minutes"
const IDS = "ids"
const VIEWERS = "viewers"
const KINDS: ReadonlyArray<DistinctKind> = ["posts", "people", "articles", "media", "notifications", "searches"]

// Keys sort by minute as text: minutes are padded to the same width.
const minuteKey = (minute: number) => String(minute).padStart(10, "0")

const open = (name: string) =>
  openDatabase(name, 1, (db) => {
    db.createObjectStore(MINUTES, { keyPath: "key" })
    db.createObjectStore(IDS)
    db.createObjectStore(VIEWERS, { keyPath: "viewerId" })
  })

/** The tally. As with the queue, failures of IndexedDB itself are defects. */
export class Tally extends Context.Service<Tally, {
  /**
   * Counts `records` (stamped, of one tab's capture) in their minutes; `handle` names their X account when the page
   * showed it. `offsetMinutes` sets where the day starts for counting each id once.
   */
  readonly add: (
    records: ReadonlyArray<CaptureRecord>,
    handle: string | null,
    offsetMinutes: number
  ) => Effect.Effect<void>
  /** Every minute counted from `from` on. */
  readonly since: (from: number) => Effect.Effect<ReadonlyArray<MinuteCounts>>
  /** Each X account signed in that a capture named: its own profile in a response, or the handle the page showed. */
  readonly viewers: Effect.Effect<ReadonlyMap<string, Viewer>>
  /** Forgets the minutes before `before`, and the ids of days before `day` (`YYYY-MM-DD`). */
  readonly prune: (before: number, day: string) => Effect.Effect<void>
}>()("@envoyos/tide-extension/Tally") {
  /** The tally in IndexedDB database `name` (`tide-tally` in the extension; a fresh one per test). */
  static readonly layerAt = (name: string) =>
    Layer.effect(
      Tally,
      Effect.gen(function*() {
        const db = yield* Effect.promise(() => open(name))
        yield* Effect.addFinalizer(() => Effect.sync(() => db.close()))

        const transact = <A>(
          stores: ReadonlyArray<string>,
          mode: IDBTransactionMode,
          run: (transaction: IDBTransaction) => Promise<A>
        ) =>
          Effect.promise(async () => {
            const transaction = db.transaction([...stores], mode)
            const [value] = await Promise.all([run(transaction), committed(transaction)])
            return value
          })

        const add = Effect.fn("Tally.add")(function*(
          records: ReadonlyArray<CaptureRecord>,
          handle: string | null,
          offsetMinutes: number
        ) {
          if (records.length === 0) return
          // Parsed before the transaction opens: it would commit while a large response is read.
          const read = records.map((record) => ({ record, contents: contentsOf(record) }))

          yield* transact([MINUTES, IDS, VIEWERS], "readwrite", async (transaction) => {
            const minutes = transaction.objectStore(MINUTES)
            const ids = transaction.objectStore(IDS)

            const keys = new Set<string>()
            const keyed = read.map(({ contents, record }) => {
              const prefix = `${dayOf(record.capturedAt, offsetMinutes)}|${record.viewerId ?? "-"}`
              return KINDS.map((kind) => {
                const fresh = contents.ids[kind].map((id) => `${prefix}|${kind}|${id}`)
                  .filter((key) => !keys.has(key))
                for (const key of fresh) keys.add(key)
                return fresh
              })
            })
            const known = await Promise.all([...keys].map((key) => result(ids.getKey(key))))
            const counted = new Set([...keys].filter((_, index) => known[index] === undefined))
            for (const key of counted) ids.put(1, key)

            const byMinute = new Map<string, MinuteRow>()
            read.forEach(({ contents, record }, index) => {
              const minute = Math.floor(record.capturedAt / 60_000)
              const key = `${minuteKey(minute)}|${record.viewerId ?? "-"}`
              const distinct: Partial<Counts> = Object.fromEntries(
                KINDS.map((kind, at) => [kind, keyed[index]![at]!.filter((id) => counted.has(id)).length])
              )
              const before = byMinute.get(key) ?? { key, minute, viewerId: record.viewerId, counts: NO_COUNTS }
              byMinute.set(key, { ...before, counts: addCounts(addCounts(before.counts, contents.counts), distinct) })
            })
            const stored = await Promise.all([...byMinute.keys()].map((key) => result(minutes.get(key))))
            ;[...byMinute.values()].forEach((row, index) => {
              const before = stored[index] as MinuteRow | undefined
              minutes.put(before === undefined ? row : { ...row, counts: addCounts(before.counts, row.counts) })
            })

            // The account's own profile in a response names it best; the page's handle only when none did.
            const named = new Map<string, Viewer>()
            const viewerId = records[0]!.viewerId
            if (handle !== null && viewerId !== null) named.set(viewerId, { handle, avatarUrl: null })
            for (const { contents, record } of read) {
              if (contents.viewer === null || record.viewerId === null) continue
              const before = named.get(record.viewerId)
              named.set(record.viewerId, {
                handle: contents.viewer.handle,
                avatarUrl: contents.viewer.avatarUrl ?? before?.avatarUrl ?? null
              })
            }
            const viewers = transaction.objectStore(VIEWERS)
            const knownViewers = await Promise.all([...named.keys()].map((id) => result(viewers.get(id))))
            ;[...named].forEach(([id, viewer], index) => {
              const before = knownViewers[index] as ViewerRow | undefined
              viewers.put(
                {
                  viewerId: id,
                  handle: viewer.handle,
                  avatarUrl: viewer.avatarUrl ?? before?.avatarUrl ?? null
                } satisfies ViewerRow
              )
            })
          })
        })

        const since = Effect.fn("Tally.since")(function*(from: number) {
          const rows = yield* transact([MINUTES], "readonly", (transaction) =>
            result(
              transaction.objectStore(MINUTES).getAll(IDBKeyRange.lowerBound(minuteKey(Math.floor(from / 60_000))))
            ))
          return (rows as Array<MinuteRow>).map(({ counts, minute, viewerId }) => ({ minute, viewerId, counts }))
        })

        const viewers = transact([VIEWERS], "readonly", async (transaction) => {
          const rows = (await result(transaction.objectStore(VIEWERS).getAll())) as Array<ViewerRow>
          return new Map(rows.map((row): [string, Viewer] => [
            row.viewerId,
            { handle: row.handle, avatarUrl: row.avatarUrl ?? null }
          ]))
        })

        const prune = Effect.fn("Tally.prune")(function*(before: number, day: string) {
          yield* transact([MINUTES, IDS], "readwrite", async (transaction) => {
            transaction.objectStore(MINUTES).delete(
              IDBKeyRange.upperBound(minuteKey(Math.floor(before / 60_000)), true)
            )
            transaction.objectStore(IDS).delete(IDBKeyRange.upperBound(day, true))
          })
        })

        return Tally.of({ add, since, viewers, prune })
      })
    )

  static readonly layer = Tally.layerAt("tide-tally")
}
