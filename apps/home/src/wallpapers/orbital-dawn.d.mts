/**
 * Orbital Dawn's worker and portable renderer.
 * @stability unstable
 * @since 0.0.1
 */
/** @internal */
export function dawnMaps(width: number, limit: number): ReadonlyArray<string>

/** @internal */
export function prepareDawn(
  canvas: OffscreenCanvas,
  device: GPUDevice,
  images: ReadonlyArray<ImageBitmap>
): (seconds: number, disabled: ReadonlySet<string>, fps: number) => void
