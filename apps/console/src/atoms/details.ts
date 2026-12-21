/**
 * Related records for the inspector.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import { connectionsDetails } from "../features/connections/atoms/connections.ts"
import { intelligenceDetails } from "../features/intelligence/atoms/intelligence.ts"
import type { Page } from "../features/shell/model/pages.ts"
import type { Projection } from "./context.ts"

const details: Partial<Record<Page, Projection>> = {
  ...connectionsDetails,
  ...intelligenceDetails
}

/**
 * Pages without related records need no second request.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const inspect: Projection = (view, get) => details[view.page]?.(view, get) ?? Effect.succeed([])
