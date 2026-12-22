/**
 * The wallpaper library's device work for one scope, owned by the atom registry so it stops with the desktop.
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { type Artwork, deviceStorage } from "../model/storage.ts"

/**
 * Read the device library and download the synced packages it lacks. A new load interrupts the one before it.
 * @internal
 */
export const libraryLoadAtom = Atom.family((_scope: string) =>
  Atom.fn((load: Effect.Effect<void>) => load).pipe(Atom.setIdleTTL(0))
)

/**
 * The one import, edit, sync or removal the library runs at a time. Failures carry the message to show.
 * @internal
 */
export const libraryTaskAtom = Atom.family((_scope: string) =>
  Atom.fn((task: Effect.Effect<unknown, unknown>) => task).pipe(Atom.setIdleTTL(0))
)

/**
 * Save a package marked untrusted. Each runs on its own, so a busy library still turns a navigating package off.
 * @internal
 */
export const quarantineAtom = Atom.family((scope: string) =>
  Atom.fn((item: Artwork) => deviceStorage(scope).save(item), { concurrent: true }).pipe(Atom.setIdleTTL(0))
)
