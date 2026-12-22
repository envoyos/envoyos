/**
 * The generated `web/src/router.tsx`.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `web/src/router.tsx`.
 * @internal
 */
export const router = `import { createRouter } from "@tanstack/react-router"
import type { AtomRegistry } from "effect/reactivity"

import { routeTree } from "./routeTree.gen.ts"

// Loaders start reads in the registry of the current session, and screens read the same atoms.
export function getRouter(registry: AtomRegistry.AtomRegistry) {
  return createRouter({ routeTree, context: { registry }, defaultPreload: "intent", scrollRestoration: true })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
`
