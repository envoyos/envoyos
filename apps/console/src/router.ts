/**
 * Browser router for the static Console host.
 * @stability unstable
 * @since 0.0.1
 */
import { createRouter } from "@tanstack/react-router"
import type { ConsoleContext } from "./routes/__root.tsx"
import { routeTree } from "./routeTree.gen.ts"

/**
 * Share grant state with loaders and route components.
 * @stability unstable
 * @category navigation
 * @since 0.0.1
 */
export function getRouter(context: ConsoleContext) {
  return createRouter({ routeTree, context, defaultPreload: "intent", scrollRestoration: true })
}

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    detailPage?: boolean
  }

  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
