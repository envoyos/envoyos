/**
 * The place a widget's settings name.
 * @stability unstable
 * @since 0.0.1
 */
import { bounded } from "./types.ts"

/** @internal */
export function coordinates(settings: Record<string, string>) {
  const lat = bounded(settings.latitude, -90, 90, NaN)
  const lon = bounded(settings.longitude, -180, 180, NaN)

  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null
}
