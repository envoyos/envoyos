// What waits to be uploaded, in IndexedDB so it survives the service worker stopping, the browser closing and days
// offline. Records are queued under the connection (server and token) they were captured with; a batch is fixed once
// formed, with its id, so a retry sends the same batch and tide stores it once.
import type { CaptureBatch } from "@envoyos/tide-domain/capture/Capture"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { committed, openDatabase, result } from "../shared/IndexedDb.ts"
import { batchSize } from "./Batches.ts"

/** A record as uploaded: stamped with when it was captured and as which X account. */
export type CaptureRecord = CaptureBatch["records"][number]

/** A batch waiting to be uploaded, under the connection its records were captured with. */
export interface PendingBatch {
  readonly batchId: string
  readonly connection: string
  readonly records: ReadonlyArray<CaptureRecord>
}

interface QueuedRow {
  readonly seq?: number
  readonly connection: string
  readonly bytes: number
  readonly record: CaptureRecord
}

interface BatchRow {
  readonly batchId: string
  readonly connection: string
  readonly seqs: ReadonlyArray<number>
}

interface TotalsRow {
  readonly key: "totals"
  readonly records: number
  readonly bytes: number
  readonly droppedOldest: number
}

const RECORDS = "records"
const BATCHES = "batches"
const STATS = "stats"
const NO_TOTALS: TotalsRow = { key: "totals", records: 0, bytes: 0, droppedOldest: 0 }

const open = (name: string) =>
  openDatabase(name, 1, (db) => {
    db.createObjectStore(RECORDS, { keyPath: "seq", autoIncrement: true }).createIndex("connection", "connection")
    db.createObjectStore(BATCHES, { keyPath: "batchId" })
    db.createObjectStore(STATS, { keyPath: "key" })
  })

/**
 * The upload queue: records in, batches out. Failures of IndexedDB itself (a full disk, a corrupt profile) are
 * defects: nothing the background could do about them would help.
 */
export class Queue extends Context.Service<Queue, {
  /** Queues `records` under `connection`. */
  readonly add: (connection: string, records: ReadonlyArray<CaptureRecord>) => Effect.Effect<void>
  /** The batch to upload next: the one already formed, else a new one from the oldest connection's oldest records. */
  readonly next: (
    limits: { readonly records: number; readonly bytes: number }
  ) => Effect.Effect<PendingBatch | undefined>
  /** The batch went up: its records leave the queue. */
  readonly complete: (batchId: string) => Effect.Effect<void>
  /** The batch is unformed again (tide found it too large): its records wait for a smaller batch. */
  readonly release: (batchId: string) => Effect.Effect<void>
  /** Drops the oldest records not in a formed batch until the queue holds at most `maxBytes`. */
  readonly trim: (maxBytes: number) => Effect.Effect<number>
  readonly totals: Effect.Effect<Omit<TotalsRow, "key">>
}>()("@envoyos/tide-extension/Queue") {
  /** The queue in IndexedDB database `name` (`tide` in the extension; a fresh one per test). */
  static readonly layerAt = (name: string) =>
    Layer.effect(
      Queue,
      Effect.gen(function*() {
        const db = yield* Effect.promise(() => open(name))
        yield* Effect.addFinalizer(() => Effect.sync(() => db.close()))

        // One IndexedDB transaction: `run` queues its requests synchronously, the effect completes when it commits.
        const transact = <A>(
          stores: ReadonlyArray<string>,
          run: (transaction: IDBTransaction) => Promise<A>
        ) =>
          Effect.promise(async () => {
            const transaction = db.transaction([...stores], "readwrite")
            const [value] = await Promise.all([run(transaction), committed(transaction)])
            return value
          })

        const totalsOf = async (stats: IDBObjectStore) =>
          ((await result(stats.get("totals"))) as TotalsRow) ?? NO_TOTALS

        const add = Effect.fn("Queue.add")(function*(connection: string, records: ReadonlyArray<CaptureRecord>) {
          if (records.length === 0) return
          yield* transact([RECORDS, STATS], async (transaction) => {
            const queued = transaction.objectStore(RECORDS)
            const stats = transaction.objectStore(STATS)
            let bytes = 0
            for (const record of records) {
              const size = JSON.stringify(record).length
              bytes += size
              queued.add({ connection, bytes: size, record } satisfies QueuedRow)
            }
            const totals = await totalsOf(stats)
            stats.put({ ...totals, records: totals.records + records.length, bytes: totals.bytes + bytes })
          })
        })

        const next = Effect.fn("Queue.next")(function*(limits: { readonly records: number; readonly bytes: number }) {
          return yield* transact([RECORDS, BATCHES], async (transaction): Promise<PendingBatch | undefined> => {
            const queued = transaction.objectStore(RECORDS)
            const batches = transaction.objectStore(BATCHES)

            const [formed] = (await result(batches.getAll(null, 1))) as Array<BatchRow>
            if (formed !== undefined) {
              const rows = (await Promise.all(formed.seqs.map((seq) => result(queued.get(seq))))) as Array<QueuedRow>
              return { batchId: formed.batchId, connection: formed.connection, records: rows.map((row) => row.record) }
            }

            const [oldest] = (await result(queued.getAll(null, 1))) as Array<QueuedRow>
            if (oldest === undefined) return undefined
            const rows = (await result(
              queued.index("connection").getAll(oldest.connection, limits.records)
            )) as Array<QueuedRow>
            const taken = rows.slice(0, batchSize(rows.map((row) => row.bytes), limits))
            const batch: BatchRow = {
              batchId: crypto.randomUUID(),
              connection: oldest.connection,
              seqs: taken.map((row) => row.seq!)
            }
            batches.put(batch)
            return { batchId: batch.batchId, connection: batch.connection, records: taken.map((row) => row.record) }
          })
        })

        const complete = Effect.fn("Queue.complete")(function*(batchId: string) {
          yield* transact([RECORDS, BATCHES, STATS], async (transaction) => {
            const queued = transaction.objectStore(RECORDS)
            const batches = transaction.objectStore(BATCHES)
            const stats = transaction.objectStore(STATS)
            const batch = (await result(batches.get(batchId))) as BatchRow | undefined
            if (batch === undefined) return
            const rows = (await Promise.all(batch.seqs.map((seq) => result(queued.get(seq))))) as Array<QueuedRow>
            for (const seq of batch.seqs) queued.delete(seq)
            batches.delete(batchId)
            const totals = await totalsOf(stats)
            stats.put({
              ...totals,
              records: totals.records - rows.length,
              bytes: totals.bytes - rows.reduce((sum, row) => sum + row.bytes, 0)
            })
          })
        })

        const release = Effect.fn("Queue.release")(function*(batchId: string) {
          yield* transact([BATCHES], async (transaction) => {
            transaction.objectStore(BATCHES).delete(batchId)
          })
        })

        const trim = Effect.fn("Queue.trim")(function*(maxBytes: number) {
          return yield* transact([RECORDS, BATCHES, STATS], async (transaction) => {
            const queued = transaction.objectStore(RECORDS)
            const stats = transaction.objectStore(STATS)
            const totals = await totalsOf(stats)
            if (totals.bytes <= maxBytes) return 0

            const formed = new Set(
              ((await result(transaction.objectStore(BATCHES).getAll())) as Array<BatchRow>).flatMap((batch) =>
                batch.seqs
              )
            )
            let bytes = totals.bytes
            let dropped = 0
            let cursor = await result(queued.openCursor())
            while (cursor !== null && bytes > maxBytes) {
              const row = cursor.value as QueuedRow
              if (!formed.has(row.seq!)) {
                cursor.delete()
                bytes -= row.bytes
                dropped += 1
              }
              cursor.continue()
              cursor = await result(cursor.request as IDBRequest<IDBCursorWithValue | null>)
            }
            stats.put({
              ...totals,
              records: totals.records - dropped,
              bytes,
              droppedOldest: totals.droppedOldest + dropped
            })
            return dropped
          })
        })

        const totals = Effect.promise(async () => {
          const { key: _key, ...rest } = await totalsOf(db.transaction(STATS).objectStore(STATS))
          return rest
        })

        return Queue.of({ add, next, complete, release, trim, totals })
      })
    )

  static readonly layer = Queue.layerAt("tide")
}
