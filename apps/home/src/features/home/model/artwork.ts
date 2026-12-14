/**
 * Device-local desktop preferences. Photos never enter the account preference document.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import goldenGate from "../../../wallpapers/golden-gate.webp"
import lake from "../../../wallpapers/lake.png"
import midnight from "../../../wallpapers/midnight.svg"
import pacific from "../../../wallpapers/pacific.webp"
import silk from "../../../wallpapers/silk.svg"
import yosemite from "../../../wallpapers/yosemite.webp"

/**
 * Store bundled wallpaper names so upgrades can change their asset hashes.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const wallpapers = {
  "Alpine glow": lake,
  Midnight: midnight,
  Silk: silk,
  "Golden Gate": goldenGate,
  Yosemite: yosemite,
  Pacific: pacific
}

/** @internal */
export function picture(key: string, preview: boolean) {
  try {
    const value = (preview ? sessionStorage : localStorage).getItem("home.picture." + key)
    return value?.startsWith("data:image/" + (key === "background" ? "jpeg" : "png") + ";base64,") ? value : undefined
  } catch {
    return undefined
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
