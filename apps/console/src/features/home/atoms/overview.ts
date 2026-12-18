/**
 * Overview projections for the current route.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Projection } from "../../../atoms/context.ts"

/**
 * The live screen subscribes to each panel independently. Only preview supplies a combined list.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const homeQueries = {
  overview: () => Effect.succeed([])
} satisfies Record<string, Projection>
