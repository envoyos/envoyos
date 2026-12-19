/**
 * The OS pins the first catalog. Only the release key can authorize later assets.
 * @stability unstable
 * @since 0.0.1
 */
import type { WallpaperCatalog } from "@envoyos/protocol/WallpaperArchive"

import pinned from "../../../wallpapers/catalog.json?raw"
import { deviceStorage } from "./storage.ts"

declare const __WALLPAPER_RELEASE_KEY__: string

/** @internal */
export type Offer = typeof WallpaperCatalog.Type.offers[number]

/** @internal */
export type Installed = Offer & { files: ReadonlyMap<string, Blob> }

/** @internal */
export const shipped: ReadonlyArray<Offer> = JSON.parse(pinned).offers

/** @internal */
export const releaseKey = typeof __WALLPAPER_RELEASE_KEY__ === "string" ? __WALLPAPER_RELEASE_KEY__ : ""

/** @internal */
export function packStorage(preview: boolean) {
  return deviceStorage<Installed>(preview ? "preview" : "device", "packs")
}

/** @internal */
export function newer(version: string, previous: string) {
  return version.localeCompare(previous, "en", { numeric: true }) > 0
}

/** @internal */
export function mergeOffers(current: ReadonlyArray<Offer>, next: ReadonlyArray<Offer>) {
  const offers = new Map(current.map((offer) => [offer.id + "/" + offer.quality, offer]))

  for (const entry of next) {
    const key = entry.id + "/" + entry.quality
    const prior = offers.get(key)

    if (!prior || newer(entry.version, prior.version)) offers.set(key, entry)
  }

  return [...offers.values()]
}
