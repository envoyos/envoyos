/**
 * One IndexedDB connection per device database for the whole page.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

// Opening a database costs a round trip before every read. The page keeps each connection until another tab
// upgrades the database or the browser closes it, and the next operation opens it again.
const connections = new Map<string, IDBDatabase>()

function connect(name: string, store: string, options: IDBObjectStoreParameters | undefined, failure: string) {
  return Effect.callback<IDBDatabase, string>((resume) => {
    const open = connections.get(name)
    if (open) return resume(Effect.succeed(open))

    let request: IDBOpenDBRequest

    try {
      request = indexedDB.open(name, 1)
    } catch {
      return resume(Effect.fail(failure))
    }

    request.onupgradeneeded = () => request.result.createObjectStore(store, options)
    request.onerror = () => resume(Effect.fail(failure))
    request.onsuccess = () => {
      const opened = request.result
      const current = connections.get(name)

      // Two operations can open the same database at once. Keep the first connection and close the other.
      if (current) {
        opened.close()
        return resume(Effect.succeed(current))
      }

      const forget = () => {
        if (connections.get(name) === opened) connections.delete(name)
      }

      opened.onversionchange = () => {
        opened.close()
        forget()
      }
      opened.onclose = forget
      connections.set(name, opened)
      resume(Effect.succeed(opened))
    }
  })
}

/**
 * Run one request in its own transaction on the page's shared connection. A database is created with a single
 * object store on first open. Fails with `failure` when the browser blocks storage or aborts the transaction.
 * @stability unstable
 * @category storage
 * @since 0.0.1
 */
export function deviceTransaction<A>(
  database: { readonly name: string; readonly store: string; readonly options?: IDBObjectStoreParameters },
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<A>,
  failure: string
) {
  return connect(database.name, database.store, database.options, failure).pipe(
    Effect.flatMap((connection) =>
      Effect.callback<A, string>((resume) => {
        try {
          const operation = connection.transaction(database.store, mode)
          const result = run(operation.objectStore(database.store))

          operation.oncomplete = () => resume(Effect.succeed(result.result))
          operation.onabort = () => resume(Effect.fail(failure))
        } catch {
          // A connection the browser closed without an event throws here. Drop it so the next operation reopens.
          if (connections.get(database.name) === connection) connections.delete(database.name)
          resume(Effect.fail(failure))
        }
      })
    )
  )
}
