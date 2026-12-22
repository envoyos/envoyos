/**
 * The activity slice: the inbox and its notifications. Domain B fills it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The activity slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ActivitySlice {
  readonly notifications: ReadonlyArray<Served<"notifications", "list">["items"][number]>
}

/**
 * Build the activity slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const activity = (_cast: Cast, _now: number): ActivitySlice => ({
  notifications: []
})
