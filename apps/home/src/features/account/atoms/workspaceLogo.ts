/**
 * The workspace logo a new owner picks during setup, cropped in the browser.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { UnsupportedLogo } from "../model/accountErrors.ts"

const types = ["image/jpeg", "image/png", "image/webp"]

// Crop locally so the original photo and its metadata never leave the browser.
const crop = Effect.fnUntraced(function*(file: File, canvas: HTMLCanvasElement) {
  if (!types.includes(file.type) || file.size > 10 * 1024 * 1024) return yield* new UnsupportedLogo()

  const bitmap = yield* Effect.tryPromise(() => createImageBitmap(file))

  return yield* Effect.try(() => {
    const context = canvas.getContext("2d")!
    const side = Math.min(bitmap.width, bitmap.height)

    context.fillStyle = "#fff"
    context.fillRect(0, 0, 256, 256)
    context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256)

    for (const quality of [0.88, 0.7, 0.5]) {
      const encoded = canvas.toDataURL("image/jpeg", quality).split(",")[1]
      if (encoded && encoded.length <= 48000) return encoded
    }

    throw new Error("Photo too large")
  }).pipe(Effect.ensuring(Effect.sync(() => bitmap.close())))
})

/**
 * Crop `file` to a 256 px square on `canvas`, which then shows it, and return it as base64 JPEG of at most 48,000
 * characters. A file of another type or over 10 MB fails with `UnsupportedLogo`; an image the browser cannot read
 * or shrink enough fails with an unknown error.
 *
 * @stability unstable
 * @category writes
 * @since 0.0.1
 */
export const cropLogoAtom = Atom.fn((input: { readonly file: File; readonly canvas: HTMLCanvasElement }) =>
  crop(input.file, input.canvas)
).pipe(Atom.setIdleTTL(0))
