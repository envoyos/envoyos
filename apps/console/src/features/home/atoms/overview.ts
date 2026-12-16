/**
 * Overview projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Projection } from "../../../atoms/context.ts"

/**
 * The bootstrap owns the overview. Only an expanded diagnostics panel needs telemetry.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const homeQueries = {
  overview: () => Effect.succeed([])
} satisfies Record<string, Projection>
