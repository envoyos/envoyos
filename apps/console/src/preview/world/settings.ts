/**
 * The settings slice: the installation's settings, notification channels and delivery rules, services and updates.
 * Domain A fills it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The settings slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface SettingsSlice {
  readonly channels: Served<"notifications", "channels">
}

/**
 * Build the settings slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const settings = (_cast: Cast, _now: number): SettingsSlice => ({
  channels: []
})
