/**
 * Durable browser replica. Keep server authorization and local device storage separate.
 * @stability unstable
 * @since 0.0.1
 */
import { type Changes, Cursor, Document, Mutation, type Outcome } from "@envoyos/sdk/Sync"
import { Effect, Schema } from "effect"
import { useEffect } from "react"

const State = Schema.Struct({
  device: Mutation.fields.device,
  cursor: Schema.NullOr(Cursor),
  documents: Schema.Array(Document),
  pending: Schema.Array(Mutation),
  conflicts: Schema.Array(Mutation.fields.operation)
})

type State = typeof State.Type

/**
 * A storage failure leaves the caller's draft intact. Never discard a corrupt or oversized local copy.
 * @stability unstable
 * @category errors
 * @since 0.0.1
 */
export class ReplicaUnavailable extends Schema.TaggedError<ReplicaUnavailable>()("ReplicaUnavailable", {
  reason: Schema.Literals(["Storage", "AlreadyQueued", "ConflictChanged"])
}) {}

/**
 * One IndexedDB record per owner and collection. Each update reads the latest state across all tabs.
 * Persist the edit before calling the transport. Retry an interrupted flush with the original ID.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function replica(scope: { application: string; installation: string; principal: string; stream: string }) {
  const key = JSON.stringify([scope.application, scope.installation, scope.principal, scope.stream])

  const change = (update: (state: State) => State) => Effect.tryPromise({
    try: () => new Promise<State>((resolve, reject) => {
      const open = indexedDB.open("envoyos.sync", 1)
      open.onupgradeneeded = () => open.result.createObjectStore("replicas")
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction("replicas", "readwrite", { durability: "strict" })
        db.close()
        const store = tx.objectStore("replicas")
        const read = store.get(key)
        tx.onabort = () => reject(tx.error)
        read.onsuccess = () => {
          try {
            const next = update(
              Schema.decodeUnknownSync(State)(
                read.result ?? {
                  device: crypto.randomUUID(),
                  cursor: null,
                  documents: [],
                  pending: [],
                  conflicts: []
                }
              )
            )
            store.put(next, key)
            tx.oncomplete = () => resolve(next)
          } catch (error) {
            tx.abort()
            reject(error)
          }
        }
      }
    }),
    catch: (error) => error instanceof ReplicaUnavailable ? error : new ReplicaUnavailable({ reason: "Storage" })
  })

  const read = change((state) => state)
  const queue = (edit: Pick<typeof Mutation.Type, "id" | "base" | "value">) => change((state) => {
    if (state.pending.some((other) => other.id === edit.id)) throw new ReplicaUnavailable({ reason: "AlreadyQueued" })
    const next = { ...edit, device: state.device, operation: crypto.randomUUID() }
    return { ...state, pending: [...state.pending, next] }
  })
  const resolve = (operation: string, revision: number, choice: "local" | "remote") => change((state) => {
    const edit = state.pending.find((item) => item.operation === operation)
    const current = state.documents.find((item) => item.id === edit?.id)
    if (!edit || !state.conflicts.includes(operation) || revision !== (current?.revision ?? 0)) {
      throw new ReplicaUnavailable({ reason: "ConflictChanged" })
    }
    const pending = state.pending.filter((item) => item !== edit)
    if (choice === "local" && (edit.value !== null || current?.value != null)) {
      pending.push({ ...edit, operation: crypto.randomUUID(), base: revision })
    }
    return { ...state, pending, conflicts: state.conflicts.filter((id) => id !== operation) }
  })
  const merge = (previous: State, response: typeof Changes.Type) => change((state) => {
    if (state.cursor?.generation !== previous.cursor?.generation || state.cursor?.offset !== previous.cursor?.offset) {
      return state
    }
    const documents = new Map((response.reset ? [] : state.documents).map((doc) => [doc.id, doc]))
    for (const doc of response.documents) documents.set(doc.id, doc)
    return { ...state, cursor: response.cursor, documents: [...documents.values()] }
  })

  const synchronize = Effect.fn("Replica.synchronize")(function*<E, R>(transport: {
    pull: (input: Pick<State, "device" | "cursor">) => Effect.Effect<typeof Changes.Type, E, R>
    push: (edit: typeof Mutation.Type) => Effect.Effect<typeof Outcome.Type, E, R>
  }) {
    const previous = yield* read
    const state = yield* merge(previous, yield* transport.pull({ device: previous.device, cursor: previous.cursor }))
    const attempts = state.pending.filter((edit) => !state.conflicts.includes(edit.operation))
    if (attempts.length === 0) return state
    const results = yield* Effect.forEach(attempts, (edit) => transport.push(edit))
    const next = yield* merge(state, yield* transport.pull({ device: state.device, cursor: state.cursor }))
    return yield* change((latest) => {
      const accepted = new Set<string>()
      const conflicts = new Set(latest.conflicts)
      for (const result of results) {
        if (result._tag === "Accepted") {
          accepted.add(result.operation)
        } else {
          const { attempted, current } = result
          if (latest.pending.some((item) => item.operation === attempted.operation)) {
            const document = next.documents.find((item) => item.id === attempted.id)
            if (current && (!document || document.revision < current.revision)) continue
            conflicts.add(attempted.operation)
          }
        }
      }
      return {
        ...latest,
        pending: latest.pending.filter((item) => !accepted.has(item.operation)),
        conflicts: [...conflicts]
      }
    })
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
