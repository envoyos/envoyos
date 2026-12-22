/**
 * Photos and tracks for media widgets stay in this browser's storage, one list per widget, outside synchronized
 * preferences.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { deviceTransaction } from "../../../lib/deviceDatabase.ts"

function mediaStore<A>(scope: string, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<A>) {
  return deviceTransaction(
    { name: "home.widgetMedia." + scope, store: "media" },
    mode,
    run,
    "Can’t access media. Check browser storage."
  )
}

const removeMedia = (scope: string, instance: string) =>
  mediaStore(scope, "readwrite", (store) => store.delete(instance)).pipe(Effect.asVoid)

/**
 * Read the files one widget keeps on this device. A widget with none reads as an empty list.
 * @internal
 */
export const loadMediaAtom = Atom.family((scope: string) =>
  Atom.family((instance: string) =>
    Atom.fn((_: void) =>
      mediaStore(scope, "readonly", (store): IDBRequest<Array<File> | undefined> => store.get(instance)).pipe(
        Effect.map((files) => files ?? [])
      )
    ).pipe(Atom.setIdleTTL(0))
  )
)

/**
 * Replace the files one widget keeps on this device. An empty list removes them.
 * @internal
 */
export const saveMediaAtom = Atom.family((scope: string) =>
  Atom.family((instance: string) =>
    Atom.fn((files: ReadonlyArray<File>) =>
      files.length
        ? mediaStore(scope, "readwrite", (store) => store.put(files, instance)).pipe(Effect.asVoid)
        : removeMedia(scope, instance)
    ).pipe(Atom.setIdleTTL(0))
  )
)

/**
 * Remove a deleted widget's files from this device. Removals run side by side, so deleting one widget never
 * cancels another's.
 * @internal
 */
export const removeMediaAtom = Atom.family((scope: string) =>
  Atom.fn((instance: string) => removeMedia(scope, instance), { concurrent: true }).pipe(Atom.setIdleTTL(0))
)
