/**
 * Device cache. Package identifiers are independent of titles and creator-supplied IDs.
 * @stability unstable
 * @since 0.0.1
 */
import type { Manifest } from "@envoyos/protocol/Wallpaper"
import type { Scene } from "@envoyos/protocol/WallpaperScene"

import { deviceTransaction } from "../../../lib/deviceDatabase.ts"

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

const failure = "Couldn’t access device storage. Check this browser’s storage and free space."

/** @internal */
export function deviceStorage<Item extends { id: string } = Artwork>(
  scope: string,
  group: "wallpapers" | "widgets" | "packs" = "wallpapers"
) {
  const database = { name: "home." + group + "." + scope, store: "artwork", options: { keyPath: "id" } }

  return {
    get: (id: string) =>
      deviceTransaction(database, "readonly", (store): IDBRequest<Item | undefined> => store.get(id), failure),
    list: deviceTransaction(database, "readonly", (store): IDBRequest<Array<Item>> => store.getAll(), failure),
    save: (item: Item) => deviceTransaction(database, "readwrite", (store) => store.put(item), failure),
    remove: (id: string) => deviceTransaction(database, "readwrite", (store) => store.delete(id), failure)
  }
}
