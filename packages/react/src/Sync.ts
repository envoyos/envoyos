/**
 * Durable browser replica. Keep server authorization and local device storage separate.
 * @stability unstable
 * @since 0.0.1
 */
import { type Changes, Cursor, Document, Mutation, type Outcome, type Pull } from "@envoyos/sdk/Sync"
import { Effect, Schema } from "effect"
import { useEffect } from "react"

const Meta = Schema.Struct({
  device: Mutation.fields.device,
  cursor: Schema.NullOr(Cursor),
  conflicts: Schema.Array(Mutation.fields.operation),
  // The tab that owns the reset in progress. Another tab's pages stop once a newer reset takes over.
  reset: Schema.NullOr(Schema.String)
})

type Meta = typeof Meta.Type
type Store = "documents" | "staging" | "pending" | "meta"

const decodeMeta = Schema.decodeUnknownSync(Meta)
const decodeDocument = Schema.decodeUnknownSync(Document)
const decodeMutation = Schema.decodeUnknownSync(Mutation)

/**
 * The replica as one value: the device, the last stored cursor, every document, the queued edits and the
 * operations held for explicit resolution.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface State {
  readonly device: string
  readonly cursor: typeof Cursor.Type | null
  readonly documents: ReadonlyArray<typeof Document.Type>
  readonly pending: ReadonlyArray<typeof Mutation.Type>
  readonly conflicts: ReadonlyArray<string>
}

/**
 * A storage failure leaves the caller's draft intact. Never discard a corrupt or oversized local copy.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReplicaUnavailable extends Schema.TaggedError<ReplicaUnavailable>()("ReplicaUnavailable", {
  reason: Schema.Literals(["Storage", "AlreadyQueued", "ConflictChanged"])
}) {}

interface Transaction {
  readonly store: (name: Store) => IDBObjectStore
  readonly on: <T>(request: IDBRequest<T>, next: (value: T) => void) => void
}

const sameCursor = (left: Meta["cursor"], right: Meta["cursor"]) =>
  left?.generation === right?.generation && left?.offset === right?.offset

/**
 * IndexedDB `envoyos.sync` version 2 keeps one record per document, staged document and queued edit, plus one
 * metadata record, for each owner and collection. An edit or a resolution writes only its own records. A reset stages
 * its pages and replaces the documents in one transaction after the last page. Persist the edit before calling the
 * transport. Retry an interrupted flush with the original ID. The replica opens one connection and closes it when
 * another tab upgrades the database.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function replica(scope: { application: string; installation: string; principal: string; stream: string }) {
  const key = JSON.stringify([scope.application, scope.installation, scope.principal, scope.stream])
  const range = IDBKeyRange.bound([key], [key, []])

  let connection: Promise<IDBDatabase> | undefined
  const connect = () =>
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("envoyos.sync", 2)
      // Beta replicas are disposable: version 2 drops the single-record layout instead of migrating it.
      open.onupgradeneeded = () => {
        const database = open.result
        for (const name of Array.from(database.objectStoreNames)) database.deleteObjectStore(name)
        database.createObjectStore("documents", { keyPath: ["scope", "id"] })
        database.createObjectStore("staging", { keyPath: ["scope", "id"] })
        database.createObjectStore("pending", { keyPath: ["scope", "operation"] })
          .createIndex("document", ["scope", "id"], { unique: true })
        database.createObjectStore("meta", { keyPath: "scope" })
      }
      open.onerror = () => {
        connection = undefined
        reject(open.error)
      }
      open.onsuccess = () => {
        const database = open.result
        database.onversionchange = () => {
          database.close()
          connection = undefined
        }
        database.onclose = () => {
          connection = undefined
        }
        resolve(database)
      }
    })

  const transact = <A>(stores: ReadonlyArray<Store>, body: (transaction: Transaction) => () => A) =>
    Effect.tryPromise({
      try: () =>
        connect().then((database) =>
          new Promise<A>((resolve, reject) => {
            const native = database.transaction(stores, "readwrite", { durability: "strict" })
            let failure: unknown
            const abort = (error: unknown) => {
              failure = error
              native.abort()
            }
            const transaction: Transaction = {
              store: (name) => native.objectStore(name),
              on: (request, next) => {
                request.onsuccess = () => {
                  try {
                    next(request.result)
                  } catch (error) {
                    abort(error)
                  }
                }
              }
            }

            let result: (() => A) | undefined
            native.oncomplete = () => result && resolve(result())
            native.onabort = () => reject(failure ?? native.error)
            try {
              result = body(transaction)
            } catch (error) {
              abort(error)
            }
          })
        ),
      catch: (error) => error instanceof ReplicaUnavailable ? error : new ReplicaUnavailable({ reason: "Storage" })
    })

  const writeMeta = (transaction: Transaction, meta: Meta) => transaction.store("meta").put({ scope: key, ...meta })
  const loadMeta = (transaction: Transaction, next: (meta: Meta) => void) =>
    transaction.on(transaction.store("meta").get(key), (found) => {
      if (found !== undefined) return next(decodeMeta(found))

      const meta: Meta = { device: crypto.randomUUID(), cursor: null, conflicts: [], reset: null }
      writeMeta(transaction, meta)
      next(meta)
    })

  const meta = transact(["meta"], (transaction) => {
    let loaded: Meta | undefined
    loadMeta(transaction, (value) => {
      loaded = value
    })
    return () => loaded!
  })

  const read = transact(["meta", "documents", "pending"], (transaction) => {
    let loaded: Meta | undefined
    let documents: Array<typeof Document.Type> = []
    let pending: Array<typeof Mutation.Type> = []
    loadMeta(transaction, (value) => {
      loaded = value
    })
    transaction.on(transaction.store("documents").getAll(range), (rows) => {
      documents = rows.map((row) => decodeDocument(row))
    })
    transaction.on(transaction.store("pending").getAll(range), (rows) => {
      pending = rows.map((row) => decodeMutation(row))
    })

    return (): State => {
      const { device, cursor, conflicts } = loaded!
      return { device, cursor, documents, pending, conflicts }
    }
  })

  const queue = (edit: Pick<typeof Mutation.Type, "id" | "base" | "value">) =>
    transact(["meta", "pending"], (transaction) => {
      let queued: typeof Mutation.Type | undefined
      loadMeta(transaction, ({ device }) => {
        const pending = transaction.store("pending")
        transaction.on(pending.index("document").count([key, edit.id]), (count) => {
          if (count > 0) throw new ReplicaUnavailable({ reason: "AlreadyQueued" })

          queued = { ...edit, device, operation: crypto.randomUUID() }
          pending.add({ scope: key, ...queued })
        })
      })
      return () => queued!
    })

  const resolve = (operation: string, revision: number, choice: "local" | "remote") =>
    transact(["meta", "pending", "documents"], (transaction) => {
      loadMeta(transaction, (state) => {
        const pending = transaction.store("pending")
        transaction.on(pending.get([key, operation]), (found) => {
          if (found === undefined || !state.conflicts.includes(operation)) {
            throw new ReplicaUnavailable({ reason: "ConflictChanged" })
          }

          const edit = decodeMutation(found)
          transaction.on(transaction.store("documents").get([key, edit.id]), (row) => {
            const current = row === undefined ? undefined : decodeDocument(row)
            if (revision !== (current?.revision ?? 0)) throw new ReplicaUnavailable({ reason: "ConflictChanged" })

            pending.delete([key, operation])
            if (choice === "local" && (edit.value !== null || current?.value != null)) {
              pending.add({ scope: key, ...edit, operation: crypto.randomUUID(), base: revision })
            }
            writeMeta(transaction, { ...state, conflicts: state.conflicts.filter((id) => id !== operation) })
          })
        })
      })
      return () => undefined
    })

  // Returns whether another page follows. A page of a reset another tab has taken over stops this one.
  const apply = (previous: Meta["cursor"], reset: string | null, response: typeof Changes.Type) =>
    transact(["meta", "documents", "staging"], (transaction) => {
      let more = false
      loadMeta(transaction, (state) => {
        const documents = transaction.store("documents")
        const staging = transaction.store("staging")

        if (reset === null) {
          for (const document of response.documents) {
            transaction.on(documents.get([key, document.id]), (row) => {
              if (row === undefined || decodeDocument(row).revision < document.revision) {
                documents.put({ scope: key, ...document })
              }
            })
          }
          if (response.next !== null) more = true
          else if (sameCursor(state.cursor, previous)) writeMeta(transaction, { ...state, cursor: response.cursor })
          return
        }

        if (response.reset) {
          staging.delete(range)
          writeMeta(transaction, { ...state, reset })
        } else if (state.reset !== reset) return

        // Pages arrive in revision order, so a later copy of a document is always the newer one.
        for (const document of response.documents) staging.put({ scope: key, ...document })
        if (response.next !== null) {
          more = true
          return
        }

        transaction.on(staging.getAll(range), (rows) => {
          documents.delete(range)
          for (const row of rows) documents.put(row)
          staging.delete(range)
          writeMeta(transaction, { ...state, cursor: response.cursor, reset: null })
        })
      })
      return () => more
    })

  const settle = (results: ReadonlyArray<typeof Outcome.Type>) =>
    transact(["meta", "pending", "documents"], (transaction) => {
      loadMeta(transaction, (state) => {
        const pending = transaction.store("pending")
        const conflicts = new Set(state.conflicts)
        for (const result of results) {
          if (result._tag === "Accepted") {
            pending.delete([key, result.operation])
            continue
          }

          const { attempted, current } = result
          transaction.on(pending.get([key, attempted.operation]), (found) => {
            if (found === undefined) return

            transaction.on(transaction.store("documents").get([key, attempted.id]), (row) => {
              const document = row === undefined ? undefined : decodeDocument(row)
              if (current && (!document || document.revision < current.revision)) return

              conflicts.add(attempted.operation)
              writeMeta(transaction, { ...state, conflicts: [...conflicts] })
            })
          })
        }
      })
      return () => undefined
    })

  const pull = Effect.fnUntraced(function*<E, R>(
    transport: (input: typeof Pull.Type) => Effect.Effect<typeof Changes.Type, E, R>
  ) {
    const { device, cursor } = yield* meta
    let page: typeof Pull.Type["page"]
    let reset: string | null = null

    while (true) {
      const response = yield* transport(page ? { device, cursor, page } : { device, cursor })
      if (response.reset) reset = crypto.randomUUID()
      if (!(yield* apply(cursor, reset, response)) || response.next === null) return

      page = { generation: response.cursor.generation, after: response.next }
    }
  })

  const synchronize = Effect.fn("Replica.synchronize")(function*<E, R>(transport: {
    pull: (input: typeof Pull.Type) => Effect.Effect<typeof Changes.Type, E, R>
    push: (edit: typeof Mutation.Type) => Effect.Effect<typeof Outcome.Type, E, R>
  }) {
    yield* pull(transport.pull)

    const state = yield* read
    const attempts = state.pending.filter((edit) => !state.conflicts.includes(edit.operation))
    if (attempts.length === 0) return state

    const results = yield* Effect.forEach(attempts, (edit) => transport.push(edit))
    yield* pull(transport.pull)
    yield* settle(results)

    return yield* read
  })

  return { read, queue, resolve, synchronize }
}

/**
 * Reconcile after reconnecting and on focus. Keep a manual retry available for interrupted requests.
 * @stability unstable
 * @category hooks
 * @since 0.0.1
 */
export function useReconnect(refresh: () => void) {
  useEffect(() => {
    window.addEventListener("online", refresh)
    window.addEventListener("focus", refresh)
    return () => {
      window.removeEventListener("online", refresh)
      window.removeEventListener("focus", refresh)
    }
  }, [refresh])
}
