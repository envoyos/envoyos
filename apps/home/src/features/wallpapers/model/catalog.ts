/**
 * Keep gallery names compatible with saved choices and key imports by unique device IDs.
 * @stability unstable
 * @since 0.0.1
 */
import type { usePersonalization } from "../../home/components/Personalization.tsx"
import type { Wallpaper } from "../../home/model/gallery.ts"
import type { Artwork } from "./storage.ts"

/** @internal */
export type Preferences = ReturnType<typeof usePersonalization>

/** @internal */
export type Card = { id: string; name: string; type: string; custom?: Artwork; original?: Wallpaper }

/** @internal */
export function needsDownload(scene?: Wallpaper) {
  return !!scene?.layers.length && !scene.files
}

/** @internal */
export function catalog(prefs: Preferences): ReadonlyArray<Card> {
  return [
    ...prefs.bundled.map((original) => ({
      id: original.name,
      name: original.name,
      type: original.layers.length ? "Scene" : "Image",
      original
    })),
    ...prefs.library.items.map((custom) => ({
      id: custom.id,
      name: custom.manifest.name,
      type: custom.manifest.type,
      custom
    }))
  ]
}
