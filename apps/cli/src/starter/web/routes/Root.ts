/**
 * The generated `web/src/routes/__root.tsx`. Every page keeps the `workspace` search parameter.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `routes/__root.tsx`.
 * @internal
 */
export const rootRoute =
  `import { createRootRouteWithContext, Outlet, retainSearchParams } from "@tanstack/react-router"
import { Schema } from "effect"
import type { AtomRegistry } from "effect/reactivity"

export interface RouterContext {
  readonly registry: AtomRegistry.AtomRegistry
}

// The API client reads the list from the address the page opened with. Links keep it, so a reload opens the same list.
const Search = Schema.Struct({ workspace: Schema.optionalKey(Schema.String) })

export const Route = createRootRouteWithContext<RouterContext>()({
  validateSearch: Schema.toStandardSchemaV1(Search),
  search: { middlewares: [retainSearchParams(["workspace"])] },
  component: Outlet
})
`
