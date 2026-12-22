/**
 * Wallpaper packs on this device: the installed list and the one transfer that may run at a time.
 * @stability unstable
 * @since 0.0.1
 */
import type { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { packStorage } from "../model/packCatalog.ts"

/**
 * Read the installed packs. Previews keep their own cache.
 * @internal
 */
export const installedPacksAtom = Atom.family((preview: boolean) =>
  Atom.fn((_: void) => packStorage(preview).list).pipe(Atom.setIdleTTL(0))
)

/**
 * The refresh, download or removal in progress. Writing `Atom.Interrupt` cancels it.
 * @internal
 */
export const packTaskAtom = Atom.family((_preview: boolean) =>
  Atom.fn((task: Effect.Effect<void>) => task).pipe(Atom.setIdleTTL(0))
)
