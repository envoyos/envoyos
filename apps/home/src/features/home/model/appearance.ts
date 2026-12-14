/**
 * Device-local desktop preferences. Photos never enter the account preference document.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import goldenGate from "../../../wallpapers/golden-gate.webp"
import pacific from "../../../wallpapers/pacific.webp"
import silk from "../../../wallpapers/silk.svg"
import yosemite from "../../../wallpapers/yosemite.webp"

/**
 * Store bundled wallpaper names so upgrades can change their asset hashes.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const wallpapers = { Silk: silk, "Golden Gate": goldenGate, Yosemite: yosemite, Pacific: pacific }

type Appearance = {
  wallpaper: string
  style: "color" | "dark" | "light"
  size: number
  magnify: boolean
}

const defaults: Appearance = { wallpaper: silk, style: "color", size: 48, magnify: true }

/**
 * Only accept bundled names and locally encoded pictures as desktop backgrounds.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export function readAppearance(preview: boolean) {
  try {
    const storage = preview ? window.sessionStorage : window.localStorage
    const style = storage.getItem("desktop.style")
    const size = Number(storage.getItem("desktop.size"))
    const saved = storage.getItem("desktop.wallpaper") ?? ""
    const wallpaper = Object.entries(wallpapers).find(([name]) => name === saved)?.[1]
    const appearance: Appearance = {
      wallpaper: wallpaper ?? (saved.startsWith("data:image/jpeg;base64,") ? saved : silk),
      style: style === "light" || style === "dark" ? style : "color",
      size: Number.isInteger(size) && size >= 44 && size <= 72 ? size : defaults.size,
      magnify: storage.getItem("desktop.magnify") !== "false"
    }

    return { appearance, blocked: false }
  } catch {
    return { appearance: defaults, blocked: true }
  }
}

/**
 * Save one setting so a dock adjustment never rewrites the user's picture.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function saveAppearance(
  preview: boolean,
  key: keyof Appearance | `icon.${string}`,
  value: Appearance[keyof Appearance]
) {
  try {
    const storage = preview ? window.sessionStorage : window.localStorage
    const wallpaper = key === "wallpaper" && Object.entries(wallpapers).find(([, url]) => url === value)

    if (value === "") storage.removeItem("desktop." + key)
    else storage.setItem("desktop." + key, wallpaper ? wallpaper[0] : String(value))

    return true
  } catch {
    return false
  }
}

/**
 * Return just the custom icon for the given app. Missing or inaccessible images use the app default.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export function readIcon(id: string, preview: boolean) {
  try {
    const storage = preview ? window.sessionStorage : window.localStorage
    const icon = storage.getItem("desktop.icon." + id)

    return icon?.startsWith("data:image/png;base64,") ? icon : ""
  } catch {
    return ""
  }
}

/**
 * Strip metadata and limit storage. Icons keep transparency and use a centered square crop.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const prepareImage = Effect.fnUntraced(function*(file: File, target: "icon" | "wallpaper") {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) {
    return yield* Effect.fail("Choose a JPEG, PNG or WebP image up to 20 MB.")
  }

  const bitmap = yield* Effect.tryPromise(() => createImageBitmap(file))

  return yield* Effect.try(() => {
    const canvas = document.createElement("canvas")
    const icon = target === "icon"
    const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height))

    canvas.width = icon ? 128 : Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = icon ? 128 : Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext("2d", { alpha: icon })
    if (!context) throw new Error("Canvas unavailable")

    context.imageSmoothingQuality = "high"
    if (icon) {
      const side = Math.min(bitmap.width, bitmap.height)
      context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 128, 128)
    } else {
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    }

    const mime = icon ? "image/png" : "image/jpeg"
    const photo = canvas.toDataURL(mime, 0.88)

    if (!photo.startsWith("data:" + mime + ";base64,")) throw new Error("Encoding failed")

    return photo
  }).pipe(Effect.ensuring(Effect.sync(() => bitmap.close())))
})
