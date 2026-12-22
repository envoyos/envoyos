/**
 * Each scene player decodes the images its layers draw, reusing the artwork it already shows.
 * @stability unstable
 * @since 0.0.1
 */
import { Data, Effect, Exit } from "effect"
import { Atom } from "effect/reactivity"

/**
 * A decoded image a scene layer draws.
 * @internal
 */
export type Artwork = HTMLCanvasElement | ImageBitmap

/**
 * Decoded artwork by path, with the blob each one came from.
 * @internal
 */
export type Decoded = ReadonlyMap<string, { readonly blob: Blob; readonly artwork: Artwork }>

/**
 * The images to decode for one scene. `previous` is what the player shows now: an entry whose blob is unchanged is
 * reused rather than decoded again.
 * @internal
 */
export interface DecodeRequest {
  readonly paths: ReadonlyArray<string>
  readonly files: ReadonlyMap<string, Blob>
  readonly previous: Decoded
}

/**
 * A scene layer names an image its files do not hold.
 * @internal
 */
export class MissingImage extends Data.TaggedError("MissingImage")<{ readonly path: string }> {}

/**
 * Free a decoded bitmap. A canvas needs no release.
 * @internal
 */
export function close(artwork: Artwork) {
  if (artwork instanceof ImageBitmap) artwork.close()
}

/**
 * Close each artwork of `from` that `keep` does not hold.
 * @internal
 */
export function closeUnused(from: Decoded, keep: Decoded) {
  const kept = new Set([...keep.values()].map(({ artwork }) => artwork))

  for (const { artwork } of from.values()) {
    if (!kept.has(artwork)) close(artwork)
  }
}

// Decode sequentially so a collection of large photos never needs full resolution in memory together.
function decodeArtwork(blob: Blob) {
  return Effect.tryPromise(() =>
    createImageBitmap(blob).then((bitmap): Artwork => {
      const scale = Math.min(1, 2560 / Math.max(bitmap.width, bitmap.height))

      if (scale === 1) return bitmap

      const scaled = document.createElement("canvas")
      const context = scaled.getContext("2d")

      // Without a 2D context the full-size bitmap still draws, at the memory cost scaling avoids.
      if (!context) return bitmap

      try {
        scaled.width = Math.max(1, Math.round(bitmap.width * scale))
        scaled.height = Math.max(1, Math.round(bitmap.height * scale))
        context.drawImage(bitmap, 0, 0, scaled.width, scaled.height)

        return scaled
      } finally {
        bitmap.close()
      }
    })
  )
}

const decodeScene = Effect.fnUntraced(function*(request: DecodeRequest) {
  const loaded = new Map<string, { readonly blob: Blob; readonly artwork: Artwork }>()

  yield* Effect.forEach(request.paths, (path) =>
    Effect.gen(function*() {
      const blob = request.files.get(path)

      if (!blob) return yield* new MissingImage({ path })

      const kept = request.previous.get(path)

      if (kept?.blob === blob) {
        loaded.set(path, kept)
        return
      }

      // Record the artwork in the same uninterruptible step that decodes it, so a cancelled decode still closes it.
      yield* decodeArtwork(blob).pipe(
        Effect.map((artwork) => loaded.set(path, { blob, artwork })),
        Effect.uninterruptible
      )
    })).pipe(
      Effect.onExit((exit) =>
        Exit.isSuccess(exit) ? Effect.void : Effect.sync(() => closeUnused(loaded, request.previous))
      )
    )

  return { request, loaded: loaded as Decoded }
})

/**
 * One player's decode. A new request interrupts the one before it, and a failed or interrupted decode closes the
 * artwork it made. The result names its request, because a superseded call can resolve with a newer result.
 * @internal
 */
export const sceneArtworkAtom = Atom.family((_player: string) => Atom.fn(decodeScene).pipe(Atom.setIdleTTL(0)))
