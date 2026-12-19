/**
 * Worker and portable wallpaper renderer.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export function prepareGargantua(
  canvas: OffscreenCanvas,
  device: GPUDevice,
  images: ReadonlyArray<ImageBitmap>
): (seconds: number, disabled: ReadonlySet<string>, fps: number) => void
