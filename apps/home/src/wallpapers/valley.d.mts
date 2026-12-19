/**
 * Worker and portable wallpaper renderer.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export function prepareValley(
  images: ReadonlyArray<ImageBitmap>
): (context: OffscreenCanvasRenderingContext2D, seconds: number, disabled: ReadonlySet<string>) => void
