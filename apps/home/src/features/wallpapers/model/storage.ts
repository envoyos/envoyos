/**
 * Device cache. Package identifiers are independent of titles and creator-supplied IDs.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import type { Scene } from "@envoyos/protocol/WallpaperScene"
import { Effect } from "effect"

/** @internal */
export interface Artwork {
  id: string
  manifest: Manifest
  files: ReadonlyMap<string, Blob>
  scene?: Scene
  remote?: string
  trusted?: boolean
  replacements?: Readonly<Record<string, string>>
}

function transaction<A>(scope: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<A>) {
  return Effect.callback<A, string>((resume) => {
    const fail = () =>
      resume(Effect.fail("Couldn’t access wallpaper storage. Check this browser’s storage and free space."))
    let request: IDBOpenDBRequest

    try {
      request = indexedDB.open("home.wallpapers." + scope, 1)
    } catch {
      return fail()
    }

    request.onupgradeneeded = () => request.result.createObjectStore("artwork", { keyPath: "id" })
    request.onerror = fail
    request.onsuccess = () => {
      const database = request.result

      try {
        const operation = database.transaction("artwork", mode)
        const result = run(operation.objectStore("artwork"))

        operation.oncomplete = () => resume(Effect.succeed(result.result))
        operation.onabort = fail
      } catch {
        fail()
      } finally {
        database.close()
      }
    }
  })
}

/** @internal */
export function deviceStorage(scope: string) {
  return {
    list: transaction(scope, "readonly", (store): IDBRequest<Array<Artwork>> => store.getAll()),
    save: (item: Artwork) => transaction(scope, "readwrite", (store) => store.put(item)),
    remove: (id: string) => transaction(scope, "readwrite", (store) => store.delete(id))
  }
}
