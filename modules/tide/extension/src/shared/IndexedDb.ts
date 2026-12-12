// IndexedDB's requests as promises, for the extension's stores (the upload queue, the local archive, the tally). A
// transaction stays open only while requests are queued on it, so callers queue every request before awaiting.

/** Opens database `name` at `version`, creating its stores with `upgrade` when it is new or older. */
export const openDatabase = (name: string, version: number, upgrade: (db: IDBDatabase) => void) =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, version)
    request.onupgradeneeded = () => upgrade(request.result)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** What `request` returns, once it succeeds. */
export const result = <A>(request: IDBRequest<A>) =>
  new Promise<A>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Settles when `transaction` commits, or fails when it is aborted. */
export const committed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
