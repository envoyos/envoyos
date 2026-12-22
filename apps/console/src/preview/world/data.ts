/**
 * The data slice: storage, uploads, backups and recovery, retention, search, database and cache. Domain B fills it.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The data slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface DataSlice {
  /** The recovery summary the overview and Backups read. */
  readonly recovery: Served<"recovery", "status">
}

/**
 * Build the data slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const data = (_cast: Cast, _now: number): DataSlice => ({
  recovery: {}
})
