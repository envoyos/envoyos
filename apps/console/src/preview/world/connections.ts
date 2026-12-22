/**
 * The connections slice: accounts, bindings, tools, flows, webhooks and integrations. Domain C fills it. The typed
 * Tide tools and tool runs in `tideTools.ts`, `toolRuns.ts`, `toolPreview.ts`, `publisher.ts` and `operations.snap`
 * are its seeds.
 * @stability unstable
 * @since 0.0.1
 */
import type { Cast } from "../cast.ts"
import type { Served } from "../served.ts"

/**
 * The connections slice.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ConnectionsSlice {
  readonly webhooks: Served<"webhooks", "list">
}

/**
 * Build the connections slice from the cast and the tab's `now`.
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const connections = (_cast: Cast, _now: number): ConnectionsSlice => ({
  webhooks: []
})
