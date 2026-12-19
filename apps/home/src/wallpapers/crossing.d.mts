/**
 * Worker and portable wallpaper renderer.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export function prepareCrossing(
  images: ReadonlyArray<ImageBitmap>
): (context: OffscreenCanvasRenderingContext2D, seconds: number, disabled: ReadonlySet<string>) => void

/** @internal */
export function quietCrossing(seconds: number, disabled: ReadonlySet<string>): boolean
