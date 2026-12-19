/**
 * Prepares a chosen image for one picture slot, so the icon and the wallpaper never cancel each other.
 * @stability unstable
 * @since 0.0.1
 */
import { Atom } from "effect/reactivity"

import { prepareImage } from "../model/artwork.ts"

/** @internal */
export const preparePicture = Atom.family((_slot: string) =>
  Atom.fn((input: { readonly file: File; readonly target: "icon" | "wallpaper" }) =>
    prepareImage(input.file, input.target)
  ).pipe(Atom.setIdleTTL(0))
)
