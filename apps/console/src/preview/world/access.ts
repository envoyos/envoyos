/**
 * The access slice: guests, grants, sessions, devices, credentials, shares and the audit log. Domain B fills it from
 * `cast.access`.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The access slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface AccessSlice {
  readonly guests: ReadonlyArray<Served<"dashboard", "accessGuests">["items"][number]>
}

/**
 * Build the access slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const access = (_cast: Cast, _now: number): AccessSlice => ({
  guests: []
})
