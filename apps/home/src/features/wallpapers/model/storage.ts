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
  /** Set when the package navigated its frame. Only a reinstall, which creates a new ID, clears it. */
  quarantined?: boolean
  replacements?: Readonly<Record<string, string>>
}

function transaction<A>(name: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<A>) {
  return Effect.callback<A, string>((resume) => {
    const fail = () =>
      resume(Effect.fail("Couldn’t access device storage. Check this browser’s storage and free space."))
    let request: IDBOpenDBRequest

    try {
      request = indexedDB.open(name, 1)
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
export function deviceStorage<Item extends { id: string } = Artwork>(
  scope: string,
  group: "wallpapers" | "widgets" | "packs" = "wallpapers"
) {
  const name = "home." + group + "." + scope

  return {
    get: (id: string) => transaction(name, "readonly", (store): IDBRequest<Item | undefined> => store.get(id)),
    list: transaction(name, "readonly", (store): IDBRequest<Array<Item>> => store.getAll()),
    save: (item: Item) => transaction(name, "readwrite", (store) => store.put(item)),
    remove: (id: string) => transaction(name, "readwrite", (store) => store.delete(id))
  }
}
